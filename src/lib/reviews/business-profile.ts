import type { GoogleProfile } from "./replies-types";

const ACCOUNT_API = "https://mybusinessaccountmanagement.googleapis.com/v1";
const LOCATION_API = "https://mybusinessbusinessinformation.googleapis.com/v1";
const REVIEW_API = "https://mybusiness.googleapis.com/v4";
const PERFORMANCE_API = "https://businessprofileperformance.googleapis.com/v1";

const googleCredentials = () => ({
  client_id: process.env.GBP_CLIENT_ID,
  client_secret: process.env.GBP_CLIENT_SECRET,
});

export const googleOAuthConfigured = () => Object.values(googleCredentials()).every(Boolean);
export const agencyGoogleConfigured = () => googleOAuthConfigured() && Boolean(process.env.GBP_REFRESH_TOKEN);
export const validGoogleId = (id: string) => /^\d{1,30}$/.test(id);

async function exchangeGoogleToken(grant: Record<string, string>) {
  const { client_id, client_secret } = googleCredentials();
  if (!(client_id && client_secret)) {
    throw new Error("Set up the Google Business Profile OAuth credentials first.");
  }
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id, client_secret, ...grant }),
    signal: AbortSignal.timeout(8_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Google authorization failed (${response.status}). Reconnect the client's Google account or check the OAuth credentials.`);
  return response.json() as Promise<{ access_token?: string; refresh_token?: string; scope?: string }>;
}

export async function googleAccessToken(refreshToken?: string) {
  if (!refreshToken) throw new Error("Connect the client's Google account first.");
  const { access_token: accessToken } = await exchangeGoogleToken({ grant_type: "refresh_token", refresh_token: refreshToken });
  if (!accessToken) throw new Error("Google did not return an access token.");
  return accessToken;
}

export function exchangeGoogleCode(code: string, verifier: string, redirectUri: string) {
  return exchangeGoogleToken({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirectUri });
}

export async function googleRequest<T>(accessToken: string, url: string, signal: AbortSignal, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.error("[google]", init?.method ?? "GET", url.split("?")[0], response.status, body.slice(0, 1000));
    throw new GoogleRequestError(response.status, googleErrorDetail(body));
  }
  return response.json() as Promise<T>;
}

/** Google's own reason for an error ("Requested entity was not found."), kept short for the admin. */
function googleErrorDetail(body: string): string {
  try {
    const error = (JSON.parse(body) as { error?: { message?: unknown; status?: unknown } }).error;
    const message = typeof error?.message === "string" ? error.message.trim() : "";
    const status = typeof error?.status === "string" ? error.status : "";
    return [status, message].filter(Boolean).join(": ").slice(0, 200);
  } catch {
    // Not JSON: Google sends a plain web page when the URL itself is unknown to it.
    return /<html/i.test(body) ? "Google answered with a web page, not the API; this Google API may not be turned on for the project" : "";
  }
}

export class GoogleRequestError extends Error {
  constructor(readonly status: number, readonly detail = "") {
    super(`Google Business Profile returned HTTP ${status}${detail ? ` (${detail})` : ""}.`);
  }
}

export type ProfileId = Pick<GoogleProfile, "accountId" | "locationId">;

export async function listGoogleProfiles(accessToken: string): Promise<GoogleProfile[]> {
  const signal = AbortSignal.timeout(38_000);
  const accounts = new Set<string>();
  const pending = [""];
  for (const parent of pending) {
    let pageToken = "";
    do {
      const params = new URLSearchParams({ pageSize: "20", ...(parent ? { parentAccount: parent } : {}), ...(pageToken ? { pageToken } : {}) });
      const page = await googleRequest<{ accounts?: { name: string; type: string }[]; nextPageToken?: string }>(accessToken, `${ACCOUNT_API}/accounts?${params}`, signal);
      for (const account of page.accounts ?? []) {
        const id = account.name.split("/")[1];
        if (!validGoogleId(id) || accounts.has(id)) continue;
        accounts.add(id);
        if (["ORGANIZATION", "USER_GROUP"].includes(account.type)) pending.push(account.name);
      }
      pageToken = page.nextPageToken ?? "";
    } while (pageToken);
  }

  type GoogleLocation = { name: string; title: string; storefrontAddress?: { addressLines?: string[]; locality?: string } };
  const profiles: GoogleProfile[] = [];
  for (const accountId of accounts) {
    let pageToken = "";
    do {
      const params = new URLSearchParams({ readMask: "name,title,storefrontAddress", pageSize: "100", ...(pageToken ? { pageToken } : {}) });
      const page = await googleRequest<{ locations?: GoogleLocation[]; nextPageToken?: string }>(accessToken, `${LOCATION_API}/accounts/${accountId}/locations?${params}`, signal);
      for (const location of page.locations ?? []) {
        const locationId = location.name.split("/")[1];
        if (!validGoogleId(locationId)) continue;
        const address = [...(location.storefrontAddress?.addressLines ?? []), location.storefrontAddress?.locality].filter(Boolean).join(", ");
        profiles.push({ accountId, locationId, title: location.title, address });
      }
      pageToken = page.nextPageToken ?? "";
    } while (pageToken);
  }
  return profiles.sort((a, b) => a.title.localeCompare(b.title));
}

export interface GoogleReview {
  reviewId: string;
  starRating: string;
  comment?: string;
  reviewer?: { displayName?: string; isAnonymous?: boolean };
  createTime: string;
  updateTime: string;
  reviewReply?: { updateTime: string };
}

const REVIEW_FIELDS = "reviewId,starRating,reviewer(displayName,isAnonymous),createTime,updateTime,reviewReply(updateTime)";

function reviewsUrl({ accountId, locationId }: ProfileId) {
  if (!validGoogleId(accountId) || !validGoogleId(locationId)) throw new Error("Invalid Google Business Profile ID.");
  return `${REVIEW_API}/accounts/${accountId}/locations/${locationId}/reviews`;
}

export function listGoogleReviews(accessToken: string, profile: ProfileId, signal: AbortSignal, pageToken = "", pageSize = 50) {
  const params = new URLSearchParams({ pageSize: String(pageSize), fields: `nextPageToken,averageRating,totalReviewCount,reviews(${REVIEW_FIELDS})`, ...(pageToken ? { pageToken } : {}) });
  return googleRequest<{ reviews?: GoogleReview[]; nextPageToken?: string; averageRating?: number; totalReviewCount?: number }>(accessToken, `${reviewsUrl(profile)}?${params}`, signal);
}

export function getGoogleReview(accessToken: string, profile: ProfileId, reviewId: string, signal: AbortSignal, includeComment = false) {
  const params = new URLSearchParams({ fields: includeComment ? `${REVIEW_FIELDS},comment` : REVIEW_FIELDS });
  return googleRequest<GoogleReview>(accessToken, `${reviewsUrl(profile)}/${encodeURIComponent(reviewId)}?${params}`, signal);
}

export function publishGoogleReply(accessToken: string, profile: ProfileId, reviewId: string, comment: string, signal: AbortSignal) {
  return googleRequest<unknown>(accessToken, `${reviewsUrl(profile)}/${encodeURIComponent(reviewId)}/reply`, signal, {
    method: "PUT",
    body: JSON.stringify({ comment }),
  });
}

/** A photo post ("update") on the listing. Google fetches the photo from photoUrl, which must be public. */
export async function publishGooglePost(accessToken: string, { accountId, locationId }: ProfileId, post: { summary: string; photoUrl: string; languageCode: string }, signal: AbortSignal) {
  if (!validGoogleId(accountId) || !validGoogleId(locationId)) throw new Error("Invalid Google Business Profile ID.");
  const send = (callButton: boolean) => googleRequest<{ name?: string; searchUrl?: string; state?: string }>(accessToken, `${REVIEW_API}/accounts/${accountId}/locations/${locationId}/localPosts`, signal, {
    method: "POST",
    // A post is a photo with text, a photo alone or text alone: only what it has is sent.
    body: JSON.stringify({
      languageCode: post.languageCode, topicType: "STANDARD",
      ...(post.summary ? { summary: post.summary } : {}),
      ...(post.photoUrl ? { media: [{ mediaFormat: "PHOTO", sourceUrl: post.photoUrl }] } : {}),
      // "Call now" under the post: Google dials the listing's own phone number.
      ...(callButton ? { callToAction: { actionType: "CALL" } } : {}),
    }),
  });
  try {
    return await send(true);
  } catch (error) {
    // A listing with no phone number refuses the button: post without it rather than not at all.
    if (error instanceof GoogleRequestError && error.status === 400) return send(false);
    throw error;
  }
}

// ---------- performance (Business Profile Performance API) ----------

export const DAILY_METRICS = [
  "BUSINESS_IMPRESSIONS_DESKTOP_MAPS", "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", "BUSINESS_IMPRESSIONS_MOBILE_MAPS", "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
  "CALL_CLICKS", "BUSINESS_DIRECTION_REQUESTS", "WEBSITE_CLICKS", "MESSAGING_CLICKS", "BUSINESS_BOOKINGS",
] as const;
export type DailyMetric = (typeof DAILY_METRICS)[number];
type GoogleDate = { year: number; month: number; day: number };
export type DailySeries = { dailyMetric: DailyMetric; timeSeries?: { datedValues?: { date: GoogleDate; value?: string }[] } };

/** Day-by-day counts for a listing between two days ("YYYY-MM-DD"), one series per metric. Google leaves out the value on a day with none. */
export async function listDailyMetrics(accessToken: string, locationId: string, from: string, to: string, signal: AbortSignal) {
  if (!validGoogleId(locationId)) throw new Error("Invalid Google Business Profile ID.");
  const params = new URLSearchParams();
  for (const metric of DAILY_METRICS) params.append("dailyMetrics", metric);
  for (const [name, day] of [["start_date", from], ["end_date", to]] as const) {
    const [year, month, date] = day.split("-").map(Number);
    params.set(`dailyRange.${name}.year`, String(year));
    params.set(`dailyRange.${name}.month`, String(month));
    params.set(`dailyRange.${name}.day`, String(date));
  }
  const data = await googleRequest<{ multiDailyMetricTimeSeries?: { dailyMetricTimeSeries?: DailySeries[] }[] }>(
    accessToken, `${PERFORMANCE_API}/locations/${locationId}:fetchMultiDailyMetricsTimeSeries?${params}`, signal,
  );
  return (data.multiDailyMetricTimeSeries ?? []).flatMap((group) => group.dailyMetricTimeSeries ?? []);
}

export type SearchKeyword = { searchKeyword: string; insightsValue?: { value?: string; threshold?: string } };

/** The words people typed on Google that showed this listing, added up over the months given ("YYYY-MM", both included). Google hides exact counts under a small threshold. */
export async function listSearchKeywords(accessToken: string, locationId: string, fromMonth: string, toMonth: string, signal: AbortSignal) {
  if (!validGoogleId(locationId)) throw new Error("Invalid Google Business Profile ID.");
  const [fromYear, fromMonthOfYear] = fromMonth.split("-").map(Number);
  const [toYear, toMonthOfYear] = toMonth.split("-").map(Number);
  const rows: SearchKeyword[] = [];
  let pageToken = "";
  do {
    const params = new URLSearchParams({
      "monthlyRange.start_month.year": String(fromYear), "monthlyRange.start_month.month": String(fromMonthOfYear),
      "monthlyRange.end_month.year": String(toYear), "monthlyRange.end_month.month": String(toMonthOfYear),
      pageSize: "100", ...(pageToken ? { pageToken } : {}),
    });
    const page = await googleRequest<{ searchKeywordsCounts?: SearchKeyword[]; nextPageToken?: string }>(
      accessToken, `${PERFORMANCE_API}/locations/${locationId}/searchkeywords/impressions/monthly?${params}`, signal,
    );
    rows.push(...(page.searchKeywordsCounts ?? []));
    pageToken = rows.length < 300 ? page.nextPageToken ?? "" : "";
  } while (pageToken);
  return rows;
}

// ---------- the listing itself: what is filled in, its photos and its posts ----------

export interface ListingDetails {
  title?: string;
  phoneNumbers?: { primaryPhone?: string };
  categories?: { primaryCategory?: { displayName?: string }; additionalCategories?: { displayName?: string }[] };
  websiteUri?: string;
  regularHours?: { periods?: unknown[] };
  profile?: { description?: string };
  storefrontAddress?: { addressLines?: string[] };
  serviceArea?: unknown;
}

/** What the owner has filled in on the listing. */
export function getListingDetails(accessToken: string, locationId: string, signal: AbortSignal) {
  if (!validGoogleId(locationId)) throw new Error("Invalid Google Business Profile ID.");
  const params = new URLSearchParams({ readMask: "title,phoneNumbers,categories,websiteUri,regularHours,profile,storefrontAddress,serviceArea" });
  return googleRequest<ListingDetails>(accessToken, `${LOCATION_API}/locations/${locationId}?${params}`, signal);
}

/** How many photos and videos the listing has, and when the newest was added. */
export async function getListingMedia(accessToken: string, { accountId, locationId }: ProfileId, signal: AbortSignal) {
  if (!validGoogleId(accountId) || !validGoogleId(locationId)) throw new Error("Invalid Google Business Profile ID.");
  const data = await googleRequest<{ mediaItems?: { createTime?: string }[]; totalMediaItemCount?: number }>(
    accessToken, `${REVIEW_API}/accounts/${accountId}/locations/${locationId}/media?pageSize=100`, signal,
  );
  const newest = (data.mediaItems ?? []).map((item) => item.createTime ?? "").sort().pop() ?? "";
  return { count: data.totalMediaItemCount ?? data.mediaItems?.length ?? 0, newest };
}

/** When each of the listing's latest posts went up (ours or anyone's), newest first. */
export async function listPostTimes(accessToken: string, { accountId, locationId }: ProfileId, signal: AbortSignal) {
  if (!validGoogleId(accountId) || !validGoogleId(locationId)) throw new Error("Invalid Google Business Profile ID.");
  const data = await googleRequest<{ localPosts?: { createTime?: string }[] }>(
    accessToken, `${REVIEW_API}/accounts/${accountId}/locations/${locationId}/localPosts?pageSize=100`, signal,
  );
  return (data.localPosts ?? []).map((post) => post.createTime ?? "").filter(Boolean).sort().reverse();
}
