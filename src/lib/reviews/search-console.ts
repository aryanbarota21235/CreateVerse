import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { BadInput } from "@/lib/admin-api";
import * as db from "@/lib/db";
import { googleAccessToken, GoogleRequestError, googleRequest } from "./business-profile";
import { appOrigin, clientGoogleConfigured, GOOGLE_CONNECT_PATH, key, readGoogleInvite, SEARCH_SCOPE, signed } from "./google-connections";

export { SEARCH_SCOPE };
import type { SearchReport, SearchRow, SearchTotals } from "./performance-types";
import type { ReviewBusiness } from "./types";

/*
 * Google Search Console for a client's website: how often the site showed in Google Search and was clicked.
 * It has its own Google connection (read-only), kept apart from the Business Profile one, so connecting or
 * removing it never disturbs the listing, the replies or the posts.
 */

const COLLECTION = "search-console-connections";
const API = "https://www.googleapis.com/webmasters/v3";
const LINK_LIFETIME_MS = 24 * 60 * 60 * 1000;

interface SearchConnection extends db.Doc { version: string; encryptedToken: string; site: string }
type Invite = ReturnType<typeof readGoogleInvite>;

const connectionFor = (business: ReviewBusiness) => db.get<SearchConnection>(COLLECTION, business.id);

export async function createSearchInvite(business: ReviewBusiness) {
  if (!clientGoogleConfigured()) throw new BadInput("The Google connection is not set up on this site yet (the Google OAuth keys and GBP_CONNECTION_SECRET).");
  const current = await connectionFor(business);
  const invite = signed({ kind: "search" as const, businessId: business.id, enrollmentId: "", version: current?.version ?? null, expires: Date.now() + LINK_LIFETIME_MS }, "google-invite");
  const url = new URL(`${GOOGLE_CONNECT_PATH}/start`, appOrigin());
  url.searchParams.set("invite", invite);
  return url.href;
}

/** A link works once: it is tied to the connection as it was when the link was made. */
export async function assertSearchInvite(business: ReviewBusiness | null, invite: Invite) {
  if (!business || invite.kind !== "search" || business.id !== invite.businessId) throw new Error("This client's Google connection is unavailable.");
  if (((await connectionFor(business))?.version ?? null) !== invite.version) throw new Error("This link was already used. Ask CreateVerse for a new link.");
  return business;
}

/** The listing link also asks for Search Console: when the client allowed it, keep that too (and the website already chosen). */
export async function saveSearchFromListing(business: ReviewBusiness, refreshToken: string) {
  const current = await connectionFor(business);
  await saveSearchConnection(business, current?.version ?? null, refreshToken, current?.site ?? "");
}

export async function saveSearchConnection(business: ReviewBusiness, expectedVersion: string | null, refreshToken: string, site = "") {
  const version = randomUUID();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("search-console-token"), iv);
  cipher.setAAD(Buffer.from(`${business.id}:${version}`));
  const ciphertext = Buffer.concat([cipher.update(refreshToken, "utf8"), cipher.final()]);
  const encryptedToken = [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
  const result = await db.saveGoogleReplySettings<SearchConnection>(business.id, { version, encryptedToken, site }, expectedVersion ?? undefined, COLLECTION);
  if (result !== "saved") throw new Error("The Google connection changed. Try again.");
}

function refreshToken(connection: SearchConnection) {
  const [iv, tag, ciphertext] = connection.encryptedToken.split(".");
  const decipher = createDecipheriv("aes-256-gcm", key("search-console-token"), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(`${connection.id}:${connection.version}`));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
}

/** The website chosen for the client: null when Search Console is not connected, "" when connected but not chosen yet. */
export async function searchSiteFor(business: ReviewBusiness) {
  const connection = await connectionFor(business);
  return connection ? connection.site : null;
}

export const removeSearchConnection = (business: ReviewBusiness) => db.remove(COLLECTION, business.id);

/** Remembers which of the account's websites belongs to this client. */
export async function chooseSearchSite(business: ReviewBusiness, site: string) {
  if (!(await connectionFor(business))) throw new BadInput("Connect Google Search Console first.");
  await db.update<SearchConnection>(COLLECTION, business.id, { site });
}

function problem(e: unknown) {
  if (e instanceof GoogleRequestError) {
    if (/SERVICE_DISABLED|has not been used|is disabled/i.test(e.detail)) {
      return "Google Search Console is not turned on yet. In Google Cloud, open the project used for the Google connection → APIs & Services → Library, turn on “Google Search Console API”, wait a few minutes and reload.";
    }
    if (e.status === 403) return `Google did not allow reading this website. The connected Google account must have the site in Search Console. (${e.detail || "HTTP 403"})`;
    if (e.status === 429) return "Google is asking us to slow down. Try again in a minute.";
  }
  return e instanceof Error ? e.message.replace("Google Business Profile", "Google Search Console") : "Google Search Console could not be read. Try again.";
}

/** "sc-domain:example.com" and "https://www.example.com/" both read as "example.com". */
export const siteName = (site: string) => site.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");

/** The account's websites, and the one for this client: the saved choice, or the only website there is (then saved, so every screen agrees). */
async function sitesFor(business: ReviewBusiness, connection: SearchConnection, token: string, signal: AbortSignal) {
  const listed = await googleRequest<{ siteEntry?: { siteUrl: string; permissionLevel?: string }[] }>(token, `${API}/sites`, signal);
  const sites = (listed.siteEntry ?? []).filter((s) => s.permissionLevel !== "siteUnverifiedUser").map((s) => s.siteUrl).sort();
  const site = sites.includes(connection.site) ? connection.site : sites.length === 1 ? sites[0] : "";
  if (site !== connection.site) await db.update<SearchConnection>(COLLECTION, business.id, { site });
  return { sites, site };
}

type ApiRow = { keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number };

/** For one search, the pages it opened; for one page, the searches that reached it (top 10 by clicks). */
export async function searchBreakdown(business: ReviewBusiness, range: { from: string; to: string }, by: "query" | "page", value: string): Promise<SearchRow[]> {
  const connection = await connectionFor(business);
  if (!connection) throw new BadInput("Connect Google Search Console first.");
  try {
    const token = await googleAccessToken(refreshToken(connection));
    const signal = AbortSignal.timeout(20_000);
    const { site } = await sitesFor(business, connection, token, signal);
    if (!site) throw new BadInput("Choose the client’s website first.");
    const data = await googleRequest<{ rows?: ApiRow[] }>(token, `${API}/sites/${encodeURIComponent(site)}/searchAnalytics/query`, signal, {
      method: "POST",
      body: JSON.stringify({
        startDate: range.from, endDate: range.to, dimensions: [by === "query" ? "page" : "query"], rowLimit: 50,
        dimensionFilterGroups: [{ filters: [{ dimension: by, operator: "equals", expression: value }] }],
      }),
    });
    return (data.rows ?? []).map((r) => ({ name: r.keys?.[0] ?? "", clicks: r.clicks ?? 0, shown: r.impressions ?? 0, position: r.position ?? 0 }));
  } catch (e) {
    throw e instanceof BadInput ? e : new BadInput(problem(e));
  }
}

/** Clicks and times shown in Google Search for the client's website between two days, with the dates compared with, and the top searches and pages. */
export async function searchReport(business: ReviewBusiness, range: { from: string; to: string; cfrom: string; cto: string }): Promise<SearchReport> {
  const empty: SearchReport = { configured: clientGoogleConfigured(), connected: false, sites: [], site: "", now: null, before: null, queries: [], pages: [], devices: [], countries: [], problem: "" };
  const connection = empty.configured ? await connectionFor(business) : null;
  if (!connection) return empty;
  const report: SearchReport = { ...empty, connected: true };
  try {
    const token = await googleAccessToken(refreshToken(connection));
    const signal = AbortSignal.timeout(30_000);
    Object.assign(report, await sitesFor(business, connection, token, signal));
    if (!report.site) return report;

    // Searches come 500 deep, so the ones that show a lot but get few clicks (the ones to work on) are in too.
    const ask = (from: string, to: string, dimension?: "query" | "page" | "device" | "country") =>
      googleRequest<{ rows?: ApiRow[] }>(token, `${API}/sites/${encodeURIComponent(report.site)}/searchAnalytics/query`, signal, {
        method: "POST", body: JSON.stringify({ startDate: from, endDate: to, ...(dimension ? { dimensions: [dimension], rowLimit: dimension === "query" ? 500 : dimension === "country" ? 10 : 100 } : {}) }),
      }).then((data) => data.rows ?? []);
    const totals = (rows: ApiRow[]): SearchTotals => ({ clicks: rows[0]?.clicks ?? 0, shown: rows[0]?.impressions ?? 0, position: rows[0]?.position ?? 0 });
    const named = (rows: ApiRow[]): SearchRow[] => rows.map((r) => ({ name: r.keys?.[0] ?? "", clicks: r.clicks ?? 0, shown: r.impressions ?? 0, position: r.position ?? 0 }));
    const [now, before, queries, pages, devices, countries] = await Promise.all([
      ask(range.from, range.to), range.cfrom ? ask(range.cfrom, range.cto) : null, ask(range.from, range.to, "query"), ask(range.from, range.to, "page"),
      ask(range.from, range.to, "device"), ask(range.from, range.to, "country"),
    ]);
    return {
      ...report, now: totals(now), before: before ? totals(before) : null,
      queries: named(queries), pages: named(pages), devices: named(devices), countries: named(countries),
    };
  } catch (e) {
    return { ...report, problem: problem(e) };
  }
}
