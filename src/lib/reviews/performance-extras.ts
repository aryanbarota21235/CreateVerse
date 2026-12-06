import { BadInput } from "@/lib/admin-api";
import { replySettingsFor } from "./auto-replies";
import { getListingDetails, getListingMedia, googleAccessToken, listDailyMetrics, listGoogleReviews, listPostTimes, listSearchKeywords, type GoogleReview } from "./business-profile";
import { getClientConnection, refreshTokenFor } from "./google-connections";
import { problem } from "./performance";
import {
  addDays, addMonthsToFirst, leadsOf, periodBefore, scoreOf, viewsOf,
  type DayNumbers, type ListingHealth, type MonthRow, type PerformanceExtras, type ReviewsSummary, type WordMove,
} from "./performance-types";
import { todayIST, usesGoogle, type ReviewBusiness } from "./types";

/*
 * The slower parts of a client's Performance page, read after the main numbers so the page opens fast:
 * the last six months one by one, the reviews, what is filled in on the listing, and the searched words
 * that moved. Each part is read on its own, so one that Google refuses does not take the others with it.
 */

const STARS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
const istDay = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString().slice(0, 10);

export async function performanceExtras(business: ReviewBusiness, range: { from: string; to: string }): Promise<PerformanceExtras> {
  if (!usesGoogle(business)) throw new BadInput("Performance needs a service that uses Google: Auto-replies or Google posts.");
  const profile = await replySettingsFor(business);
  if (!profile.locationId) throw new BadInput("Connect the client's Google account and choose the listing first.");
  let token: string;
  try {
    token = await googleAccessToken(refreshTokenFor(await getClientConnection(business)));
  } catch (e) {
    throw new BadInput(problem(e));
  }
  const signal = AbortSignal.timeout(40_000);
  const today = todayIST();

  /** The last six full months, each with our score against the month before it. */
  const months = async (): Promise<MonthRow[]> => {
    const first = addMonthsToFirst(today, -7);
    const last = addDays(addMonthsToFirst(today, 0), -1);
    const byMonth = new Map<string, DayNumbers[]>();
    for (let day = first; day <= last; day = addDays(day, 1)) {
      const row: DayNumbers = { date: day, search: 0, maps: 0, mobile: 0, calls: 0, directions: 0, website: 0, messages: 0, bookings: 0 };
      byMonth.set(day.slice(0, 7), [...(byMonth.get(day.slice(0, 7)) ?? []), row]);
    }
    const dayRow = (date: { year: number; month: number; day: number }) =>
      byMonth.get(`${date.year}-${String(date.month).padStart(2, "0")}`)?.[date.day - 1];
    for (const series of await listDailyMetrics(token, profile.locationId, first, last, signal)) {
      for (const { date, value } of series.timeSeries?.datedValues ?? []) {
        const row = dayRow(date);
        const n = Number(value) || 0;
        if (!row || !n) continue;
        const metric = series.dailyMetric;
        if (metric.startsWith("BUSINESS_IMPRESSIONS")) { if (metric.endsWith("MAPS")) row.maps += n; else row.search += n; }
        else if (metric === "CALL_CLICKS") row.calls += n;
        else if (metric === "BUSINESS_DIRECTION_REQUESTS") row.directions += n;
        else if (metric === "WEBSITE_CLICKS") row.website += n;
        else if (metric === "MESSAGING_CLICKS") row.messages += n;
        else if (metric === "BUSINESS_BOOKINGS") row.bookings += n;
      }
    }
    const names = [...byMonth.keys()].sort();
    const total = (days: DayNumbers[], value: (d: DayNumbers) => number) => days.reduce((t, d) => t + value(d), 0);
    return names.slice(1).map((month, i) => {
      const [days, before] = [byMonth.get(month)!, byMonth.get(names[i])!];
      const [views, leads] = [total(days, viewsOf), total(days, leadsOf)];
      return {
        month, views, leads, calls: total(days, (d) => d.calls), directions: total(days, (d) => d.directions), website: total(days, (d) => d.website),
        score: views || leads ? scoreOf(days, before).total : null,
      };
    }).reverse();
  };

  /** The rating and count from Google, and the newest reviews (up to 500) for the star mix, replies and what is new. */
  const reviews = async (): Promise<ReviewsSummary> => {
    const all: GoogleReview[] = [];
    let [pageToken, average, total] = ["", 0, 0];
    for (let page = 0; page < 10; page++) {
      const data = await listGoogleReviews(token, profile, signal, pageToken);
      if (page === 0) [average, total] = [data.averageRating ?? 0, data.totalReviewCount ?? 0];
      all.push(...(data.reviews ?? []));
      pageToken = data.nextPageToken ?? "";
      if (!pageToken) break;
    }
    const before = periodBefore(range.from, range.to);
    const between = (first: string, last: string) => all.filter((r) => { const day = istDay(r.createTime); return day >= first && day <= last; }).length;
    const stars = [0, 0, 0, 0, 0];
    for (const review of all) { const n = STARS[review.starRating]; if (n) stars[n - 1]++; }
    return {
      total: total || all.length, average, stars, read: all.length, replied: all.filter((r) => r.reviewReply).length,
      fresh: between(range.from, range.to), freshBefore: between(before.from, before.to),
      waiting: all.filter((r) => !r.reviewReply).slice(0, 5).map((r) => ({
        name: r.reviewer?.isAnonymous ? "A Google user" : r.reviewer?.displayName || "A Google user", stars: STARS[r.starRating] ?? 0, day: istDay(r.createTime),
      })),
    };
  };

  /** What is filled in on the listing, its photos and its latest post. Photos and posts are extra: without them the checklist still shows. */
  const listing = async (): Promise<ListingHealth> => {
    const [details, media, posts] = await Promise.all([
      getListingDetails(token, profile.locationId, signal),
      getListingMedia(token, profile, signal).catch(() => null),
      listPostTimes(token, profile, signal).catch(() => null),
    ]);
    const description = details.profile?.description?.trim() ?? "";
    const extra = details.categories?.additionalCategories?.length ?? 0;
    const postDays = posts?.map(istDay) ?? [];
    return {
      checks: [
        { label: "Phone number", done: Boolean(details.phoneNumbers?.primaryPhone), tip: "People cannot call without it." },
        { label: "Website", done: Boolean(details.websiteUri), tip: "Add the website so the Website button shows." },
        { label: "Opening hours", done: Boolean(details.regularHours?.periods?.length), tip: "Google shows “open now” only when hours are set." },
        { label: "Description", done: description.length >= 250, tip: description ? `Only ${description.length} letters. Write 250 or more (750 is the limit).` : "Write what the business does, 250 letters or more." },
        { label: "Main category", done: Boolean(details.categories?.primaryCategory?.displayName), tip: "The main category decides which searches show the listing." },
        { label: "More categories", done: extra > 0, tip: "Add the other things the business does, to show in more searches." },
        { label: "Address or service area", done: Boolean(details.storefrontAddress?.addressLines?.length || details.serviceArea), tip: "Needed to show on the map." },
        ...(media ? [{ label: "10 or more photos", done: media.count >= 10, tip: `${media.count} so far. Listings with more photos get more calls and direction requests.` }] : []),
        ...(posts ? [{ label: "A post in the last 30 days", done: Boolean(postDays[0] && postDays[0] >= addDays(today, -30)), tip: postDays[0] ? "The last post is older than 30 days." : "No post yet." }] : []),
      ],
      photos: media?.count ?? null, newestPhoto: media?.newest ? istDay(media.newest) : "",
      newestPost: postDays[0] ?? "", postsInDates: posts ? postDays.filter((day) => day >= range.from && day <= range.to).length : null,
    };
  };

  /** Searched words in the last full month against the month before: the ones that moved most. Words under Google's small threshold are left out. */
  const movesMonth = addMonthsToFirst(today, -1).slice(0, 7);
  const moves = async (): Promise<WordMove[]> => {
    const earlier = addMonthsToFirst(today, -2).slice(0, 7);
    // Every word of both months, side by side. Google gives an exact count only from 15 up; below that it says "under 15".
    const [now, was] = await Promise.all([movesMonth, earlier].map(async (month) =>
      new Map((await listSearchKeywords(token, profile.locationId, month, month, signal)).map((w) => {
        const exact = Number(w.insightsValue?.value) || 0;
        return [w.searchKeyword, { count: exact || Number(w.insightsValue?.threshold) || 0, under: !exact }] as const;
      })),
    ));
    const size = (c?: { count: number; under: boolean }) => (!c ? 0 : c.under ? 1 : c.count);
    return [...new Set([...now.keys(), ...was.keys()])]
      .map((keyword) => {
        const [n, w] = [now.get(keyword), was.get(keyword)];
        return { keyword, now: n?.under ? n.count : n?.count ?? 0, was: w?.under ? w.count : w?.count ?? 0, nowUnder: Boolean(n?.under), wasUnder: Boolean(w?.under), order: size(n) * 1000 + size(w) };
      })
      .sort((a, b) => b.order - a.order)
      .slice(0, 300)
      .map(({ order: _order, ...move }) => move);
  };

  const [m, r, l, w] = await Promise.allSettled([months(), reviews(), listing(), moves()]);
  const said = (result: PromiseSettledResult<unknown>) => (result.status === "rejected" ? problem(result.reason) : "");
  return {
    months: m.status === "fulfilled" ? m.value : [], monthsProblem: said(m),
    reviews: r.status === "fulfilled" ? r.value : null, reviewsProblem: said(r),
    listing: l.status === "fulfilled" ? l.value : null, listingProblem: said(l),
    moves: w.status === "fulfilled" ? w.value : [], movesMonth, movesProblem: said(w),
  };
}
