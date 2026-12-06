import { todayIST } from "./types";

/** What a listing got on one day, from Google. */
export interface DayNumbers {
  /** "YYYY-MM-DD" */
  date: string;
  /** People who saw the listing on Google Search, and on Google Maps. Views are the two added together. */
  search: number;
  maps: number;
  /** How many of those views were on a phone; the rest were on a computer. */
  mobile: number;
  calls: number;
  directions: number;
  website: number;
  messages: number;
  bookings: number;
}

export interface SearchedWord {
  keyword: string;
  count: number;
  /** True when Google gives only "fewer than `count`", which it does for rarely searched words. */
  under: boolean;
}

export interface PerformanceReport {
  /** The dates asked for, one row per day, oldest first. */
  from: string;
  to: string;
  days: DayNumbers[];
  /** The dates to compare with: the ones asked for, or the same length of time just before. Empty when that is further back than Google keeps. */
  beforeFrom: string;
  beforeTo: string;
  before: DayNumbers[];
  /** Replies our auto-replies posted and Google posts we sent between the dates. */
  replies: number;
  posts: number;
  /** Google gives searched words by whole month only: the months they are for ("YYYY-MM"), and the words, most searched first. */
  wordsFrom: string;
  wordsTo: string;
  words: SearchedWord[];
  /** Set when Google would not give the searched words, so the rest still shows. */
  wordsProblem: string;
}

export const viewsOf = (d: DayNumbers) => d.search + d.maps;
/** Calls, direction requests, website clicks, messages and bookings: people who did something, not only looked. */
export const leadsOf = (d: DayNumbers) => d.calls + d.directions + d.website + d.messages + d.bookings;

export const sum = (days: DayNumbers[], value: (d: DayNumbers) => number) => days.reduce((total, d) => total + value(d), 0);

export const bandOf = (total: number) =>
  total >= 80 ? { word: "Strong", colour: "#059669" } : total >= 60 ? { word: "Good", colour: "#0284c7" } : total >= 40 ? { word: "Average", colour: "#d97706" } : { word: "Needs work", colour: "#e11d48" };

/**
 * Our own score out of 100 for the chosen dates, so one number says how the listing is doing. Not Google's.
 * 40 points: how many of the people who saw the listing did something (10 in 100 or more gets all 40).
 * 30 points each: views and leads per day against the dates compared with (the same gets 15, half again
 * as many or more gets 30, half as many or fewer gets 0). Per day, so dates of different lengths compare fairly.
 */
export function scoreOf(days: DayNumbers[], before: DayNumbers[]) {
  const [views, leads] = [sum(days, viewsOf), sum(days, leadsOf)];
  const perDay = (total: number, n: number) => (n ? total / n : 0);
  const growth = (now: number, was: number) => (was ? (now - was) / was : now ? 0.5 : 0);
  const forGrowth = (g: number) => Math.min(30, Math.max(0, (g + 0.5) * 30));
  const rate = views ? leads / views : 0;
  const viewsGrowth = growth(perDay(views, days.length), perDay(sum(before, viewsOf), before.length));
  const leadsGrowth = growth(perDay(leads, days.length), perDay(sum(before, leadsOf), before.length));
  const said = (g: number) => (Math.abs(g) < 0.005 ? "same per day" : `${Math.round(Math.abs(g) * 100)}% ${g > 0 ? "more" : "fewer"} per day`);
  const parts = [
    { label: "People who acted", got: Math.min(40, (rate / 0.1) * 40), max: 40, note: `${(rate * 100).toFixed(1)} in 100 viewers` },
    { label: "Views growth", got: forGrowth(viewsGrowth), max: 30, note: said(viewsGrowth) },
    { label: "Leads growth", got: forGrowth(leadsGrowth), max: 30, note: said(leadsGrowth) },
  ];
  const total = Math.round(parts.reduce((t, part) => t + part.got, 0));
  const band = bandOf(total);
  return { total, parts, band };
}

// ---------- dates ("YYYY-MM-DD"), shared by the page and the server ----------

export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The same day of the month `n` months later (or earlier); the 1st stays the 1st. */
export function addMonthsToFirst(day: string, n: number) {
  const d = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/** How many whole calendar months the dates cover exactly (1 Oct to 30 Nov is 2), or 0 when they do not. */
export function wholeMonths(from: string, to: string) {
  if (!from.endsWith("-01") || addDays(to, 1).slice(8) !== "01") return 0;
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = addDays(to, 1).split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

/** Google's numbers take a few days to settle, so the newest day offered is three days back. */
export const latestDay = () => addDays(todayIST(), -3);
/** Google keeps about 18 months. */
export const earliestDay = () => addMonthsToFirst(todayIST(), -18);

/** The time just before `from`..`to` to compare with: whole months against whole months, otherwise the same number of days. */
export function periodBefore(from: string, to: string) {
  const months = wholeMonths(from, to);
  return { from: months ? addMonthsToFirst(from, -months) : addDays(from, -daysBetween(from, to)), to: addDays(from, -1) };
}

export const dayName = (day: string, year = false) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
export const monthName = (month: string, long = false) =>
  new Date(`${month.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: long ? "long" : "short", year: long ? "numeric" : "2-digit", timeZone: "UTC" });

/** "November 2026", "October to November 2026" or "5 Nov to 3 Dec 2026". */
export function rangeName(from: string, to: string) {
  const months = wholeMonths(from, to);
  if (months === 1) return monthName(from, true);
  if (months > 1) return `${from.slice(0, 4) === to.slice(0, 4) ? monthName(from, true).replace(/ \d{4}$/, "") : monthName(from, true)} to ${monthName(to, true)}`;
  return from === to ? dayName(from, true) : `${dayName(from, from.slice(0, 4) !== to.slice(0, 4))} to ${dayName(to, true)}`;
}

// ---------- the rest of the page: month by month, reviews, the listing itself, words that moved ----------

export interface MonthRow { month: string; views: number; leads: number; calls: number; directions: number; website: number; score: number | null }

export interface ReviewsSummary {
  total: number;
  average: number;
  /** How many reviews have each number of stars, index 0 for one star. Counted from the newest reviews read (`read`). */
  stars: number[];
  read: number;
  replied: number;
  /** New reviews between the dates, and in the dates compared with. */
  fresh: number;
  freshBefore: number;
  waiting: { name: string; stars: number; day: string }[];
}

export interface ListingCheck { label: string; done: boolean; tip: string }
export interface ListingHealth { checks: ListingCheck[]; photos: number | null; newestPhoto: string; newestPost: string; postsInDates: number | null }
/** A searched word in the last full month and the month before. `under` = Google only says "fewer than 15" (count 0 = not listed at all). */
export interface WordMove { keyword: string; now: number; was: number; nowUnder: boolean; wasUnder: boolean }

/** Each part comes with its own problem line, so one part failing never hides the others. */
export interface PerformanceExtras {
  months: MonthRow[]; monthsProblem: string;
  reviews: ReviewsSummary | null; reviewsProblem: string;
  listing: ListingHealth | null; listingProblem: string;
  moves: WordMove[]; movesMonth: string; movesProblem: string;
}

// ---------- Google Search Console: the client's website in Google Search ----------

export interface SearchTotals { clicks: number; shown: number; position: number }
export interface SearchRow extends SearchTotals { name: string }
export interface SearchReport {
  /** The site's Google keys are set, so a connection link can be made. */
  configured: boolean;
  connected: boolean;
  /** The websites the connected Google account has in Search Console, and the one used for this client ("" until chosen). */
  sites: string[];
  site: string;
  now: SearchTotals | null;
  before: SearchTotals | null;
  queries: SearchRow[];
  pages: SearchRow[];
  /** Clicks by phone, computer and tablet, and by country (Google gives no city). */
  devices: SearchRow[];
  countries: SearchRow[];
  problem: string;
}

/**
 * Searches worth working on for the website: Google already shows it for them, but not at the top
 * (position 4 to 20, the lower half of page one and page two), most shown first. Moving these up
 * brings the most new clicks for the least work.
 */
export function searchesToWorkOn(queries: SearchRow[]) {
  return queries.filter((q) => q.position >= 3.5 && q.position <= 20 && q.shown >= 5).sort((a, b) => b.shown - a.shown);
}

/** Words people typed to find the listing that the website does not show for on page one: ideas for the website's pages. */
export function wordsMissingFromSite(words: SearchedWord[], queries: SearchRow[]) {
  const onSite = new Map(queries.map((q) => [q.name.toLowerCase().trim(), q]));
  return words.map((w) => ({ ...w, site: onSite.get(w.keyword.toLowerCase().trim()) ?? null })).filter((w) => !w.site || w.site.position > 10);
}

const COUNTRY: Record<string, string> = { ind: "India", usa: "United States", gbr: "United Kingdom", can: "Canada", aus: "Australia", are: "UAE", nzl: "New Zealand", deu: "Germany", sgp: "Singapore", sau: "Saudi Arabia", pak: "Pakistan", npl: "Nepal", bgd: "Bangladesh", zzz: "Unknown" };
export const countryName = (code: string) => COUNTRY[code.toLowerCase()] ?? code.toUpperCase();
