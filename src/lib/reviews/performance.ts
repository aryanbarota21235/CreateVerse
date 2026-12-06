import { BadInput } from "@/lib/admin-api";
import { postedReplies, replySettingsFor } from "./auto-replies";
import { googleAccessToken, GoogleRequestError, listDailyMetrics, listSearchKeywords, type DailyMetric } from "./business-profile";
import { getClientConnection, refreshTokenFor } from "./google-connections";
import { listPosts } from "./google-posts";
import type { MonthNumbers, PerformanceReport, SearchedWord } from "./performance-types";
import { todayIST, usesGoogle, type ReviewBusiness } from "./types";

/*
 * A client's Google numbers, read live from Google's Business Profile Performance API with the same
 * connection Auto-replies and Google posts use. Nothing is stored: Google keeps about 18 months.
 */

const FIELD: Record<DailyMetric, keyof Pick<MonthNumbers, "views" | "calls" | "directions" | "website" | "messages" | "bookings">> = {
  BUSINESS_IMPRESSIONS_DESKTOP_MAPS: "views", BUSINESS_IMPRESSIONS_DESKTOP_SEARCH: "views",
  BUSINESS_IMPRESSIONS_MOBILE_MAPS: "views", BUSINESS_IMPRESSIONS_MOBILE_SEARCH: "views",
  CALL_CLICKS: "calls", BUSINESS_DIRECTION_REQUESTS: "directions", WEBSITE_CLICKS: "website",
  BUSINESS_CONVERSATIONS: "messages", BUSINESS_BOOKINGS: "bookings",
};

/** "YYYY-MM" for the month `back` months before the month of `day`. */
function monthBefore(day: string, back: number) {
  const d = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - back);
  return d.toISOString().slice(0, 7);
}

const lastDayOf = (month: string) => {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
};

/** What Google said, in words the admin can act on. */
function problem(e: unknown) {
  if (e instanceof GoogleRequestError) {
    if (/SERVICE_DISABLED|has not been used|is disabled|not turned on/i.test(e.detail)) {
      return "Google's performance numbers are not turned on yet. In Google Cloud, open the project used for the Google connection → APIs & Services → Library, turn on “Business Profile Performance API”, wait a few minutes and reload.";
    }
    if (e.status === 403) return `Google did not allow reading this listing's numbers. Check that the connected Google account still manages the listing. (${e.detail || "HTTP 403"})`;
    if (e.status === 404) return "Google could not find this listing. Choose the listing again in the Google connection.";
    if (e.status === 429) return "Google is asking us to slow down. Try again in a minute.";
  }
  return e instanceof Error ? e.message : "Google's numbers could not be read. Try again.";
}

export async function performanceReport(business: ReviewBusiness): Promise<PerformanceReport> {
  if (!usesGoogle(business)) throw new BadInput("Performance needs a service that uses Google: Auto-replies or Google posts.");
  const profile = await replySettingsFor(business);
  if (!profile.locationId) throw new BadInput("Connect the client's Google account and choose the listing first.");

  const today = todayIST();
  const names = Array.from({ length: 6 }, (_, i) => monthBefore(today, 6 - i));
  const months = new Map<string, MonthNumbers>(names.map((month) => [month, { month, views: 0, calls: 0, directions: 0, website: 0, messages: 0, bookings: 0, replies: 0, posts: 0 }]));
  const signal = AbortSignal.timeout(25_000);

  let accessToken: string;
  try {
    accessToken = await googleAccessToken(refreshTokenFor(await getClientConnection(business)));
    for (const series of await listDailyMetrics(accessToken, profile.locationId, `${names[0]}-01`, lastDayOf(names[5]), signal)) {
      const field = FIELD[series.dailyMetric];
      if (!field) continue;
      for (const { date, value } of series.timeSeries?.datedValues ?? []) {
        const row = months.get(`${date.year}-${String(date.month).padStart(2, "0")}`);
        if (row) row[field] += Number(value) || 0;
      }
    }
  } catch (e) {
    throw new BadInput(problem(e));
  }

  // Our own work in the same months, from our own records.
  const [replies, posts] = await Promise.all([postedReplies(business.id), listPosts(business.id)]);
  const istMonth = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString().slice(0, 7);
  for (const reply of replies) { const row = months.get(istMonth(reply.createdAt)); if (row) row.replies++; }
  for (const post of posts) { const row = post.status === "posted" && post.postedAt ? months.get(istMonth(post.postedAt)) : undefined; if (row) row.posts++; }

  // Searched words come a month at a time and can be late: take the newest of the last two months that has any.
  let words: SearchedWord[] = [];
  let wordsMonth = names[5];
  let wordsProblem = "";
  try {
    for (const month of [names[5], names[4]]) {
      const rows = await listSearchKeywords(accessToken, profile.locationId, month, signal);
      words = rows.map(({ searchKeyword, insightsValue }) => {
        const exact = Number(insightsValue?.value);
        return exact > 0 ? { keyword: searchKeyword, count: exact, under: false } : { keyword: searchKeyword, count: Number(insightsValue?.threshold) || 0, under: true };
      }).filter((word) => word.keyword && word.count > 0)
        .sort((a, b) => Number(a.under) - Number(b.under) || b.count - a.count).slice(0, 25);
      if (words.length) { wordsMonth = month; break; }
    }
  } catch (e) {
    wordsProblem = problem(e);
  }

  return { months: [...months.values()], wordsMonth, words, wordsProblem };
}
