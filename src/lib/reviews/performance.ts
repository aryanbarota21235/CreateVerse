import { BadInput } from "@/lib/admin-api";
import { postedReplies, replySettingsFor } from "./auto-replies";
import { googleAccessToken, GoogleRequestError, listDailyMetrics, listSearchKeywords, type DailyMetric } from "./business-profile";
import { getClientConnection, refreshTokenFor } from "./google-connections";
import { listPosts } from "./google-posts";
import { addDays, addMonthsToFirst, dayName, earliestDay, periodBefore, type DayNumbers, type PerformanceReport, type SearchedWord } from "./performance-types";
import { todayIST, usesGoogle, type ReviewBusiness } from "./types";

/*
 * A client's Google numbers, read live from Google's Business Profile Performance API with the same
 * connection Auto-replies and Google posts use. Nothing is stored: Google keeps about 18 months.
 */

/** Where each of Google's counts goes in a day's row. A view is counted under where it was seen, and again under "mobile" when it was on a phone. */
const FIELDS: Record<DailyMetric, (keyof Omit<DayNumbers, "date">)[]> = {
  BUSINESS_IMPRESSIONS_DESKTOP_MAPS: ["maps"], BUSINESS_IMPRESSIONS_DESKTOP_SEARCH: ["search"],
  BUSINESS_IMPRESSIONS_MOBILE_MAPS: ["maps", "mobile"], BUSINESS_IMPRESSIONS_MOBILE_SEARCH: ["search", "mobile"],
  CALL_CLICKS: ["calls"], BUSINESS_DIRECTION_REQUESTS: ["directions"], WEBSITE_CLICKS: ["website"],
  MESSAGING_CLICKS: ["messages"], BUSINESS_BOOKINGS: ["bookings"],
};

const validDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(`${day}T00:00:00Z`)) && new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;

/** What Google said, in words the admin can act on. */
export function problem(e: unknown) {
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

/**
 * The numbers between two days (both included), with other dates to compare against: the ones given, or
 * the same length of time just before. No dates given: last month.
 */
export async function performanceReport(business: ReviewBusiness, range: { from?: string; to?: string; compareFrom?: string; compareTo?: string } = {}): Promise<PerformanceReport> {
  if (!usesGoogle(business)) throw new BadInput("Performance needs a service that uses Google: Auto-replies or Google posts.");
  const profile = await replySettingsFor(business);
  if (!profile.locationId) throw new BadInput("Connect the client's Google account and choose the listing first.");

  const today = todayIST();
  const from = range.from || addMonthsToFirst(today, -1);
  const to = range.to || addDays(addMonthsToFirst(today, 0), -1);
  if (!validDay(from) || !validDay(to)) throw new BadInput("Pick both dates.");
  if (from > to) throw new BadInput("The first date must be on or before the second.");
  if (to >= today) throw new BadInput("Pick dates before today: Google has no numbers for today yet.");
  if (from < earliestDay()) throw new BadInput(`Google keeps about 18 months. Pick a first date on or after ${dayName(earliestDay(), true)}.`);

  // Compare with the dates asked for; otherwise the time just before, unless that is further back than Google keeps.
  const chosen = Boolean(range.compareFrom || range.compareTo);
  const before = chosen ? { from: range.compareFrom ?? "", to: range.compareTo ?? "" } : periodBefore(from, to);
  if (chosen) {
    if (!validDay(before.from) || !validDay(before.to)) throw new BadInput("Pick both dates to compare with.");
    if (before.from > before.to) throw new BadInput("In the dates to compare with, the first date must be on or before the second.");
    if (before.to >= today) throw new BadInput("Pick dates to compare with that are before today.");
    if (before.from < earliestDay()) throw new BadInput(`Google keeps about 18 months. Compare with dates on or after ${dayName(earliestDay(), true)}.`);
  }
  const compare = chosen || before.from >= earliestDay();
  const signal = AbortSignal.timeout(25_000);

  let accessToken: string;
  let days: DayNumbers[];
  let earlier: DayNumbers[];
  try {
    const token = accessToken = await googleAccessToken(refreshTokenFor(await getClientConnection(business)));
    const read = async (first: string, last: string) => {
      const rows = new Map<string, DayNumbers>();
      for (let day = first; day <= last; day = addDays(day, 1)) {
        rows.set(day, { date: day, search: 0, maps: 0, mobile: 0, calls: 0, directions: 0, website: 0, messages: 0, bookings: 0 });
      }
      for (const series of await listDailyMetrics(token, profile.locationId, first, last, signal)) {
        const fields = FIELDS[series.dailyMetric];
        if (!fields) continue;
        for (const { date, value } of series.timeSeries?.datedValues ?? []) {
          const row = rows.get(`${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`);
          if (row) for (const field of fields) row[field] += Number(value) || 0;
        }
      }
      return [...rows.values()];
    };
    [days, earlier] = await Promise.all([read(from, to), compare ? read(before.from, before.to) : []]);
  } catch (e) {
    throw new BadInput(problem(e));
  }

  // Our own work between the same dates, from our own records.
  const [replies, posts] = await Promise.all([postedReplies(business.id), listPosts(business.id)]);
  const inRange = (iso: string) => {
    const day = new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString().slice(0, 10);
    return day >= from && day <= to;
  };

  // Searched words come by whole month and can be late: the months the dates touch, or the month before when Google has none yet.
  let words: SearchedWord[] = [];
  let [wordsFrom, wordsTo] = [from.slice(0, 7), to.slice(0, 7)];
  let wordsProblem = "";
  try {
    const monthBefore = addMonthsToFirst(from, -1).slice(0, 7);
    for (const [first, last] of [[wordsFrom, wordsTo], [monthBefore, monthBefore]]) {
      const found = await listSearchKeywords(accessToken, profile.locationId, first, last, signal);
      words = found.map(({ searchKeyword, insightsValue }) => {
        const exact = Number(insightsValue?.value);
        return exact > 0 ? { keyword: searchKeyword, count: exact, under: false } : { keyword: searchKeyword, count: Number(insightsValue?.threshold) || 0, under: true };
      }).filter((word) => word.keyword && word.count > 0)
        .sort((a, b) => Number(a.under) - Number(b.under) || b.count - a.count).slice(0, 300);
      if (words.length) { [wordsFrom, wordsTo] = [first, last]; break; }
    }
  } catch (e) {
    wordsProblem = problem(e);
  }

  return {
    from, to, days,
    beforeFrom: before.from, beforeTo: before.to, before: earlier,
    replies: replies.filter((reply) => inRange(reply.createdAt)).length,
    posts: posts.filter((post) => post.status === "posted" && post.postedAt && inRange(post.postedAt)).length,
    wordsFrom, wordsTo, words, wordsProblem,
  };
}
