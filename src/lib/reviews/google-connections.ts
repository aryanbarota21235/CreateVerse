import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import * as db from "@/lib/db";
import { site } from "@/lib/site";
import { agencyGoogleConfigured, googleOAuthConfigured } from "./business-profile";
import { usesGoogle, type ReviewBusiness } from "./types";

export const GOOGLE_SCOPE = "https://www.googleapis.com/auth/business.manage";
/** Read-only Google Search Console, asked for on the same link so one Allow covers the listing and the website. */
export const SEARCH_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
export const GOOGLE_CONNECT_COOKIE = "cv_google_connect";
export const GOOGLE_CONNECT_PATH = "/api/reviews/google";
const CONNECTIONS = "google-reply-connections";
const LINK_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const SESSION_SECONDS = 600;

interface Connection extends db.Doc {
  enrollmentId: string;
  version: string;
  encryptedToken: string | null;
}

interface Invite {
  /** "search" is a link for Google Search Console; without it the link is for the Business Profile. */
  kind?: "search";
  businessId: string;
  enrollmentId: string;
  version: string | null;
  expires: number;
}

interface GoogleSession {
  invite: string;
  state: string;
  verifier: string;
  expires: number;
}

export function key(purpose: string) {
  const secret = process.env.GBP_CONNECTION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Set a random GBP_CONNECTION_SECRET of at least 32 characters.");
  return createHmac("sha256", secret).update(purpose).digest();
}

export const clientGoogleConfigured = () => googleOAuthConfigured() && (process.env.GBP_CONNECTION_SECRET?.length ?? 0) >= 32;
export const appOrigin = () => new URL(process.env.GBP_APP_ORIGIN || site.url).origin;
export const googleRedirectUri = () => new URL(`${GOOGLE_CONNECT_PATH}/callback`, appOrigin()).href;

export function signed<T extends { expires: number }>(value: T, purpose: string) {
  const payload = Buffer.from(JSON.stringify(value)).toString("base64url");
  const mac = createHmac("sha256", key(purpose)).update(payload).digest("base64url");
  return `${payload}.${mac}`;
}

export function readSigned<T extends { expires: number }>(token: string, purpose: string): T {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined || token.length > 3000) throw new Error("This Google connection link is invalid.");
  const expected = createHmac("sha256", key(purpose)).update(payload).digest();
  const supplied = Buffer.from(signature, "base64url");
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) throw new Error("This Google connection link is invalid.");
  const value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as T;
  if (!(value.expires > Date.now())) throw new Error("This Google connection link has expired.");
  return value;
}

export async function getClientConnection(business: ReviewBusiness) {
  const row = await db.get<Connection>(CONNECTIONS, business.id);
  return row?.enrollmentId === business.replyEnrollmentId ? row : null;
}

export async function listClientConnectionVersions() {
  const rows = await db.list<Connection>(CONNECTIONS);
  return new Map(rows.map(({ id, enrollmentId, version, encryptedToken }) => [id, { enrollmentId, version, connected: Boolean(encryptedToken) }]));
}

export const hasClientGoogleAccess = (connection: Connection | null) =>
  connection ? Boolean(connection.encryptedToken) && clientGoogleConfigured() : agencyGoogleConfigured();

export function refreshTokenFor(connection: Connection | null) {
  if (!connection) return process.env.GBP_REFRESH_TOKEN;
  if (!connection.encryptedToken) return undefined;
  const [iv, tag, ciphertext] = connection.encryptedToken.split(".");
  const decipher = createDecipheriv("aes-256-gcm", key("google-refresh-token"), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(`${connection.id}:${connection.enrollmentId}:${connection.version}`));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
}

export async function createGoogleInvite(business: ReviewBusiness) {
  if (!clientGoogleConfigured() || !business.replyEnrollmentId) throw new Error("Configure client OAuth first.");
  const current = await getClientConnection(business);
  const invite = signed({ businessId: business.id, enrollmentId: business.replyEnrollmentId, version: current?.version ?? null, expires: Date.now() + LINK_LIFETIME_MS }, "google-invite");
  const url = new URL(`${GOOGLE_CONNECT_PATH}/start`, appOrigin());
  url.searchParams.set("invite", invite);
  return url.href;
}

export const readGoogleInvite = (token: string) => readSigned<Invite>(token, "google-invite");
export const readGoogleSession = (token: string) => readSigned<GoogleSession>(token, "google-session");

export function googleAuthorization(invite: string, scope = `${GOOGLE_SCOPE} ${SEARCH_SCOPE}`) {
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const cookie = signed({ invite, state, verifier, expires: Date.now() + SESSION_SECONDS * 1000 }, "google-session");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: process.env.GBP_CLIENT_ID ?? "", redirect_uri: googleRedirectUri(), scope,
    access_type: "offline", response_type: "code", prompt: "consent select_account", state,
    code_challenge_method: "S256", code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  }).toString();
  return { url, cookie };
}

export async function assertGoogleInvite(business: ReviewBusiness | null, invite: Invite) {
  if (!business || business.id !== invite.businessId || business.replyEnrollmentId !== invite.enrollmentId || !usesGoogle(business)) {
    throw new Error("This client's Google connection is unavailable.");
  }
  if (((await getClientConnection(business))?.version ?? null) !== invite.version) {
    throw new Error("This link was already used or the connection changed. Ask CreateVerse for a new link.");
  }
  return business;
}

export async function saveClientConnection(business: ReviewBusiness, expectedVersion: string | null, refreshToken: string | null) {
  if (!business.replyEnrollmentId) throw new Error("This client's Google connection is unavailable.");
  const version = randomUUID();
  let encryptedToken: string | null = null;
  if (refreshToken) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key("google-refresh-token"), iv);
    cipher.setAAD(Buffer.from(`${business.id}:${business.replyEnrollmentId}:${version}`));
    const ciphertext = Buffer.concat([cipher.update(refreshToken, "utf8"), cipher.final()]);
    encryptedToken = [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
  }
  const result = await db.saveGoogleReplySettings<Connection>(business.id, { enrollmentId: business.replyEnrollmentId, version, encryptedToken }, expectedVersion ?? undefined, CONNECTIONS);
  if (result !== "saved") throw new Error("The Google connection changed. Reopen the client and try again.");
}
