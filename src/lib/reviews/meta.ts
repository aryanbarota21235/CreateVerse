import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import * as db from "@/lib/db";
import { appOrigin, key, readSigned, signed } from "./google-connections";
import { hasSocial, type ReviewBusiness } from "./types";

/*
 * Instagram and Facebook, through the client's own Facebook sign-in ("Facebook Login").
 * The client opens a connect link, signs in and picks their Page. We keep that Page's access, encrypted,
 * and post to the Page and to the Instagram business account linked to it.
 */

export const META_CONNECT_COOKIE = "cv_meta_connect";
export const META_CONNECT_PATH = "/api/reviews/meta";
export const META_SESSION_SECONDS = 600;
const CONNECTIONS = "meta-connections";
const LINK_LIFETIME_MS = 24 * 60 * 60 * 1000;
/** Post to the Page, see which Pages the client picked, and post to the Instagram account linked to the Page. */
const SCOPES = ["pages_show_list", "pages_manage_posts", "pages_read_engagement", "instagram_basic", "instagram_content_publish"];
const version = () => process.env.META_GRAPH_VERSION || "v26.0";

export interface MetaPage {
  id: string;
  name: string;
  /** The Instagram business account linked to this Page; empty when there is none. */
  igId: string;
  igUsername: string;
}

interface Connection extends db.Doc {
  businessId: string;
  /** Changes with every connect, so an old connect link stops working once it is used. */
  version: string;
  pages: MetaPage[];
  /** The Page posts go to. Empty until one is chosen (only when the client allowed several). */
  pageId: string;
  /** Each Page's access, encrypted together. */
  encryptedTokens: string;
  /** Set when Facebook said the sign-in is no longer valid (the client changed their password, removed our access...). A new connect clears it. */
  expired?: boolean;
}

interface Invite { businessId: string; version: string | null; expires: number }
interface Session { invite: string; state: string; expires: number }

/** A refusal from Meta, with its own error code (190 = the client's sign-in is no longer valid). */
export class MetaError extends Error {
  constructor(public status: number, public code: number, message: string) {
    super(message);
  }
}

export const metaConfigured = () =>
  Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET) && (process.env.GBP_CONNECTION_SECRET?.length ?? 0) >= 32;
export const metaRedirectUri = () => new URL(`${META_CONNECT_PATH}/callback`, appOrigin()).href;

/** Names (never values) of the server settings still missing, for the admin screen. */
export function missingMetaSettings() {
  const missing: string[] = [];
  if (!process.env.META_APP_ID) missing.push("META_APP_ID");
  if (!process.env.META_APP_SECRET) missing.push("META_APP_SECRET");
  if ((process.env.GBP_CONNECTION_SECRET?.length ?? 0) < 32) missing.push("GBP_CONNECTION_SECRET");
  return missing;
}

async function graph<T>(path: string, params: Record<string, string>, method: "GET" | "POST" = "GET", signal = AbortSignal.timeout(25_000)): Promise<T> {
  const url = new URL(`https://graph.facebook.com/${version()}/${path}`);
  const form = new URLSearchParams(params);
  if (method === "GET") url.search = form.toString();
  const response = await fetch(url, { method, body: method === "POST" ? form : undefined, signal, cache: "no-store" });
  const json = (await response.json().catch(() => null)) as { error?: { message?: string; code?: number; error_user_msg?: string } } | null;
  if (!response.ok || !json || json.error) {
    throw new MetaError(response.status, json?.error?.code ?? 0, json?.error?.error_user_msg || json?.error?.message || "Meta did not answer.");
  }
  return json as T;
}

// ---------- the saved connection ----------

const getConnection = (businessId: string) => db.findOne<Connection>(CONNECTIONS, { businessId });

function seal(tokens: Record<string, string>, businessId: string, connectionVersion: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("meta-page-tokens"), iv);
  cipher.setAAD(Buffer.from(`${businessId}:${connectionVersion}`));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(tokens), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

function pageToken(connection: Connection) {
  const [iv, tag, ciphertext] = connection.encryptedTokens.split(".");
  const decipher = createDecipheriv("aes-256-gcm", key("meta-page-tokens"), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(`${connection.businessId}:${connection.version}`));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  const tokens = JSON.parse(Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8")) as Record<string, string>;
  return tokens[connection.pageId];
}

export interface MetaState {
  /** The server has the Meta app's settings. */
  configured: boolean;
  missing: string[];
  connected: boolean;
  /** Connected and a Page chosen: posts can go out. */
  ready: boolean;
  /** Facebook said the client's sign-in no longer works: they need a new connect link. */
  expired: boolean;
  pages: MetaPage[];
  page: MetaPage | null;
}

function stateOf(connection: Connection | null): MetaState {
  const page = connection?.pages.find((p) => p.id === connection.pageId) ?? null;
  const configured = metaConfigured();
  return { configured, missing: missingMetaSettings(), connected: Boolean(connection?.pages.length), ready: configured && Boolean(page) && !connection?.expired, expired: Boolean(connection?.expired), pages: connection?.pages ?? [], page };
}

/** What the admin screen may know about a client's connection. No access keys. */
export const metaStateFor = async (business: ReviewBusiness) => stateOf(hasSocial(business) ? await getConnection(business.id) : null);

/** The same for every client at once (the Clients list and the Today page). */
export async function metaStateByBusiness(): Promise<Record<string, MetaState>> {
  return Object.fromEntries((await db.list<Connection>(CONNECTIONS)).map((c) => [c.businessId, stateOf(c)]));
}

export async function chooseMetaPage(business: ReviewBusiness, pageId: unknown) {
  const connection = await getConnection(business.id);
  if (!connection || !connection.pages.some((p) => p.id === pageId)) throw new Error("Choose one of the Pages the client allowed.");
  return stateOf(await db.update<Connection>(CONNECTIONS, connection.id, { pageId: pageId as string }));
}

/** Forgets the client's Facebook access. Posts already sent stay where they are. */
export async function disconnectMeta(businessId: string) {
  const connection = await getConnection(businessId);
  // The emptied record stays, with a new stamp, so no connect link made before this works again.
  if (connection) await db.update<Connection>(CONNECTIONS, connection.id, { version: randomUUID(), pages: [], pageId: "", encryptedTokens: "", expired: false });
}

// ---------- the connect link ----------

export async function createMetaInvite(business: ReviewBusiness) {
  if (!metaConfigured()) throw new Error("Add the Meta app settings on the server first.");
  if (!hasSocial(business)) throw new Error("This client does not have Instagram and Facebook.");
  const current = await getConnection(business.id);
  const invite = signed({ businessId: business.id, version: current?.version ?? null, expires: Date.now() + LINK_LIFETIME_MS }, "meta-invite");
  const url = new URL(`${META_CONNECT_PATH}/start`, appOrigin());
  url.searchParams.set("invite", invite);
  return url.href;
}

/** The client and the link still match: the service is on, and the link has not been used since it was made. */
export async function assertMetaInvite(business: ReviewBusiness | null, token: string) {
  const invite = readSigned<Invite>(token, "meta-invite");
  if (!business || business.id !== invite.businessId || !hasSocial(business)) throw new Error("This connect link is unavailable.");
  if (((await getConnection(business.id))?.version ?? null) !== invite.version) throw new Error("This link was already used. Ask CreateVerse for a new one.");
  return business;
}
export const metaInviteBusinessId = (token: string) => readSigned<Invite>(token, "meta-invite").businessId;
export const readMetaSession = (token: string) => readSigned<Session>(token, "meta-session");

/** Where to send the client to sign in with Facebook, and the short-lived cookie that ties their return to this link. */
export function metaAuthorization(invite: string) {
  const state = randomBytes(32).toString("base64url");
  const cookie = signed({ invite, state, expires: Date.now() + META_SESSION_SECONDS * 1000 }, "meta-session");
  const url = new URL(`https://www.facebook.com/${version()}/dialog/oauth`);
  url.search = new URLSearchParams({
    client_id: process.env.META_APP_ID ?? "", redirect_uri: metaRedirectUri(), state, response_type: "code", scope: SCOPES.join(","),
  }).toString();
  return { url, cookie };
}

/** The client came back from Facebook: turn the code into lasting Page access and save it. */
export async function completeMetaConnection(business: ReviewBusiness, inviteVersion: string | null, code: string) {
  const app = { client_id: process.env.META_APP_ID ?? "", client_secret: process.env.META_APP_SECRET ?? "" };
  const short = await graph<{ access_token: string }>("oauth/access_token", { ...app, redirect_uri: metaRedirectUri(), code });
  // A long-lived sign-in gives Page access that does not run out after an hour.
  const long = await graph<{ access_token: string }>("oauth/access_token", { ...app, grant_type: "fb_exchange_token", fb_exchange_token: short.access_token });
  const listed = await graph<{ data?: { id: string; name: string; access_token?: string; instagram_business_account?: { id: string; username?: string } }[] }>(
    "me/accounts", { fields: "id,name,access_token,instagram_business_account{id,username}", limit: "100", access_token: long.access_token });
  const granted = (listed.data ?? []).filter((p) => p.id && p.access_token);
  if (!granted.length) return false;

  const current = await getConnection(business.id);
  if ((current?.version ?? null) !== inviteVersion) throw new Error("This link was already used.");
  const pages: MetaPage[] = granted.map((p) => ({ id: p.id, name: p.name, igId: p.instagram_business_account?.id ?? "", igUsername: p.instagram_business_account?.username ?? "" }));
  const connectionVersion = randomUUID();
  const data = {
    businessId: business.id, version: connectionVersion, pages, expired: false,
    // One Page allowed: that is the one. Several: keep the earlier choice if it is still there, else the team picks.
    pageId: pages.length === 1 ? pages[0].id : pages.some((p) => p.id === current?.pageId) ? (current?.pageId ?? "") : "",
    encryptedTokens: seal(Object.fromEntries(granted.map((p) => [p.id, p.access_token as string])), business.id, connectionVersion),
  };
  if (current) await db.update<Connection>(CONNECTIONS, current.id, data);
  else await db.insert<Connection>(CONNECTIONS, data);
  return true;
}

// ---------- posting ----------

export type SocialPlace = "facebook" | "instagram";
export const PLACE_NAME: Record<SocialPlace, string> = { facebook: "Facebook", instagram: "Instagram" };

/**
 * Sends one photo post to the Page and, when one is linked, to Instagram. `sent` holds what an earlier try
 * already reached, so nothing is posted twice; `onSent` saves each place as soon as it is done.
 */
export async function publishSocial(
  business: ReviewBusiness,
  post: { text: string; photoUrl: string; sent: Partial<Record<SocialPlace, string>> },
  onSent: (place: SocialPlace, link: string) => Promise<void>,
  signal: AbortSignal,
) {
  const connection = await getConnection(business.id);
  const page = connection?.pages.find((p) => p.id === connection.pageId);
  if (!connection || !page || !metaConfigured()) throw new Error("Connect the client's Facebook Page first, in the Instagram and Facebook tab.");
  if (connection.expired) throw new Error("The client's Facebook sign-in is no longer valid. Send them a new connect link from the Instagram and Facebook tab.");
  const access_token = pageToken(connection);
  const caption: Record<string, string> = post.text ? { caption: post.text } : {};

  if (!post.sent.facebook) {
    try {
      const made = await graph<{ id: string; post_id?: string }>(`${page.id}/photos`, { url: post.photoUrl, ...caption, access_token }, "POST", signal);
      await onSent("facebook", `https://www.facebook.com/${made.post_id ?? made.id}`);
    } catch (e) {
      await markExpired(connection, e);
      throw placed("facebook", e);
    }
  }
  if (page.igId && !post.sent.instagram) {
    try {
      // Instagram takes the photo in two steps: it fetches it into a "container", then publishes that.
      const container = await graph<{ id: string }>(`${page.igId}/media`, { image_url: `${post.photoUrl}?fit=instagram`, ...caption, access_token }, "POST", signal);
      for (let tries = 0; tries < 5; tries++) {
        const { status_code } = await graph<{ status_code?: string }>(container.id, { fields: "status_code", access_token }, "GET", signal);
        if (status_code === "ERROR" || status_code === "EXPIRED") throw new MetaError(400, 0, "Instagram could not read the photo.");
        if (status_code !== "IN_PROGRESS") break;
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      const media = await graph<{ id: string }>(`${page.igId}/media_publish`, { creation_id: container.id, access_token }, "POST", signal);
      const link = await graph<{ permalink?: string }>(media.id, { fields: "permalink", access_token }, "GET", signal).catch(() => null);
      await onSent("instagram", link?.permalink || (page.igUsername ? `https://www.instagram.com/${page.igUsername}/` : "https://www.instagram.com/"));
    } catch (e) {
      await markExpired(connection, e);
      throw placed("instagram", e);
    }
  }
}

/** Says, in plain words, which place refused and what to do about it. */
/** Facebook's "sign-in no longer valid" (code 190): remember it, so every screen asks for a new connect link. */
async function markExpired(connection: Connection, e: unknown) {
  if (e instanceof MetaError && e.code === 190) await db.update<Connection>(CONNECTIONS, connection.id, { expired: true }).catch(() => null);
}

function placed(place: SocialPlace, e: unknown) {
  const name = PLACE_NAME[place];
  if (e instanceof MetaError) {
    if (e.code === 190) return new Error(`${name}: the client's Facebook sign-in is no longer valid. Send them a new connect link from the Instagram and Facebook tab.`);
    if (e.code === 10 || e.code === 200 || e.status === 403) return new Error(`${name} did not allow this post. The client may have removed our access, or the Meta app is not approved for this account yet.`);
    return new Error(`${name} refused the post: ${e.message.slice(0, 160)}`);
  }
  if (e instanceof Error && e.name === "TimeoutError") return new Error(`${name} took too long to answer. Try again.`);
  return new Error(`${name}: ${e instanceof Error ? e.message : "the post could not be sent."}`);
}
