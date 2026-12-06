"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Check, Eye, FileText, Gauge, Globe, MapPin, MessageCircle, Minus, Phone, RefreshCw, Search, Star, Users, X } from "lucide-react";
import { CARD, PRIMARY } from "@/lib/reviews/look";
import {
  addDays, addMonthsToFirst, bandOf, dayName, daysBetween, earliestDay, latestDay, leadsOf, monthName, rangeName, scoreOf, sum, viewsOf, wholeMonths,
  countryName, searchesToWorkOn, wordsMissingFromSite, type DayNumbers, type PerformanceExtras, type SearchedWord, type PerformanceReport, type SearchReport, type SearchRow,
} from "@/lib/reviews/performance-types";
import { hasReviewReplies, todayIST, type ReviewBusiness } from "@/lib/reviews/types";
import { Empty, Panel, Problem, TABLE, TD, TH, TR } from "../ui";
import { OUTLINE, clientPath } from "./parts";

const num = (n: number) => n.toLocaleString("en-IN");

/** The numbers the page shows, each with where Google gets it from, in plain words. */
const METRICS: { id: string; label: string; icon: typeof Eye; value: (d: DayNumbers) => number; means: string }[] = [
  { id: "views", label: "Views on Google", icon: Eye, value: viewsOf,
    means: "People who saw this listing on Google Search or Google Maps. Google counts a person once a day, however many times they look." },
  { id: "leads", label: "Leads", icon: Users, value: leadsOf,
    means: "Everyone who tapped a button on the Google listing: Call, Directions, Website, Message or Book, added together. These people did something, not only looked. Enquiry forms on the website are not counted here." },
  { id: "calls", label: "Call taps", icon: Phone, value: (d) => d.calls,
    means: "Taps on the Call button on the listing. Someone who reads the number and dials it by hand is not counted." },
  { id: "directions", label: "Direction taps", icon: MapPin, value: (d) => d.directions,
    means: "People who pressed the Directions button on the listing, to have Google Maps show them the way to the shop." },
  { id: "website", label: "Website taps", icon: Globe, value: (d) => d.website,
    means: "Taps on the Website button on the Google listing, which open the website saved on the listing. People who reach the website from normal Google search results are in “Website in Google Search” further down." },
  { id: "messages", label: "Message and booking taps", icon: MessageCircle, value: (d) => d.messages + d.bookings,
    means: "Taps on the WhatsApp or message button on the listing, and bookings made with a Book button on it. Many listings have neither, so this is often 0." },
];

/** How a number moved against the dates compared with: "14%" up or down, or flat. A few percent either way is not a real change. */
function change(now: number, before: number): { way: "up" | "down" | "flat"; text: string } {
  if (!before) return { way: now ? "up" : "flat", text: now ? "New" : "Same" };
  const pct = Math.round(((now - before) / before) * 100);
  if (Math.abs(pct) < 5) return { way: "flat", text: now === before ? "Same" : "About the same" };
  return { way: pct > 0 ? "up" : "down", text: `${Math.abs(pct)}%` };
}
const WAY = {
  up: { icon: ArrowUpRight, pill: "bg-emerald-50 text-emerald-700", text: "text-emerald-700" },
  down: { icon: ArrowDownRight, pill: "bg-rose-50 text-rose-700", text: "text-rose-700" },
  flat: { icon: Minus, pill: "bg-slate-100 text-slate-600", text: "text-slate-500" },
} as const;

type Point = { label: string; full: string; value: number };

/** Days as they are for up to 45 days, whole months when the dates are three or more whole months, weeks otherwise. */
function points(days: DayNumbers[], by: "day" | "week" | "month", value: (d: DayNumbers) => number): Point[] {
  if (by === "day") return days.map((d) => ({ label: dayName(d.date), full: dayName(d.date, true), value: value(d) }));
  const out: Point[] = [];
  days.forEach((d, i) => {
    const fresh = by === "month" ? i === 0 || d.date.slice(0, 7) !== days[i - 1].date.slice(0, 7) : i % 7 === 0;
    if (fresh) out.push({ label: by === "month" ? monthName(d.date) : dayName(d.date), full: "", value: 0 });
    const point = out[out.length - 1];
    point.value += value(d);
    point.full = by === "month" ? monthName(d.date, true) : rangeName(days[i - (i % 7)].date, d.date);
  });
  return out;
}

/**
 * Two lines on one chart: the chosen dates, and the dates compared with, lined up from their first day.
 * Moving over the chart (or tapping it) shows both numbers for that point. No chart library.
 */
function Lines({ now, before, word }: { now: Point[]; before: Point[]; word: string }) {
  const [at, setAt] = useState<number | null>(null);
  // Drawn at the width it really has, so it never slides sideways and the text stays a readable size on a phone.
  const frame = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const fit = () => setW(Math.max(260, Math.round(el.clientWidth)));
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const [H, L, R, T, B] = [W < 480 ? 210 : 250, 40, 12, 14, 30];
  const count = Math.max(now.length, before.length, 2);
  const peak = Math.max(1, ...now.map((p) => p.value), ...before.map((p) => p.value));
  // A round top for the scale, so the side numbers are easy to read.
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 20000, 50000].find((s) => s * 4 >= peak) ?? Math.ceil(peak / 4);
  const top = step * 4;
  const x = (i: number) => L + (i * (W - L - R)) / (count - 1);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const path = (line: Point[]) => line.map((p, i) => `${x(i)},${y(p.value)}`).join(" ");
  const every = Math.ceil(now.length / (W < 480 ? 4 : 7));
  const dots = now.length <= 45;
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round((((e.clientX - box.left) / box.width) * W - L) / ((W - L - R) / (count - 1)));
    setAt(Math.min(count - 1, Math.max(0, i)));
  };
  const here = at === null ? null : { now: now[at], before: before[at], left: (x(at) / W) * 100 };
  const diff = here?.now && here.before ? here.now.value - here.before.value : 0;
  return (
    <div className="relative" ref={frame}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full touch-pan-y" role="img" aria-label={`${word}: the chosen dates against the dates compared with`}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(i * step)} y2={y(i * step)} stroke="#102A43" strokeOpacity={i ? 0.07 : 0.2} />
            <text x={L - 8} y={y(i * step) + 4} textAnchor="end" fontSize="11" fill="#64748b">{num(i * step)}</text>
          </g>
        ))}
        {now.map((p, i) => (i % every === 0 ? <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : "middle"} fontSize="11" fill="#64748b">{p.label}</text> : null))}
        {at !== null && <line x1={x(at)} x2={x(at)} y1={T} y2={H - B} stroke="#102A43" strokeOpacity="0.25" />}
        <defs><linearGradient id="perf-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#0284c7" stopOpacity="0.16" /><stop offset="1" stopColor="#0284c7" stopOpacity="0" /></linearGradient></defs>
        {now.length > 1 && <polygon points={`${x(0)},${y(0)} ${path(now)} ${x(now.length - 1)},${y(0)}`} fill="url(#perf-fill)" />}
        {before.length > 1 && <polyline points={path(before)} fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="5 5" strokeLinejoin="round" />}
        {now.length > 1 && <polyline points={path(now)} fill="none" stroke="#0284c7" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {before.map((p, i) => (
          <circle key={`b${i}`} cx={x(i)} cy={y(p.value)} r={i === at ? 5 : before.length === 1 ? 4 : dots ? 2.5 : 0} fill="#f59e0b" stroke="#fff" strokeWidth={i === at ? 1.5 : 0} />
        ))}
        {now.map((p, i) => (
          <circle key={`n${i}`} cx={x(i)} cy={y(p.value)} r={i === at ? 6 : now.length === 1 ? 5 : dots ? 3.5 : 0} fill="#0284c7" stroke="#fff" strokeWidth="1.5" />
        ))}
      </svg>
      {here && (here.now || here.before) && (
        <div role="status" className="pointer-events-none absolute top-0 z-10 w-max max-w-[260px] rounded-xl bg-[#102A43] px-3 py-2 text-xs text-white shadow-lg"
          style={{ left: `${here.left}%`, transform: `translateX(${here.left < 25 ? "0" : here.left > 75 ? "-100%" : "-50%"})` }}>
          {here.now && <div><i className="mr-1.5 inline-block size-2 rounded-full bg-sky-400" />{here.now.full}: <b className="text-sm">{num(here.now.value)}</b></div>}
          {here.before && <div className="mt-0.5"><i className="mr-1.5 inline-block size-2 rounded-full bg-amber-400" />{here.before.full}: <b className="text-sm">{num(here.before.value)}</b></div>}
          {here.now && here.before && <div className="mt-1 border-t border-white/20 pt-1 text-white/80">{diff === 0 ? "The same" : `${num(Math.abs(diff))} ${diff > 0 ? "more" : "fewer"} than the compared date`}</div>}
        </div>
      )}
    </div>
  );
}

/** One bar cut in two, with both parts named: "Google Search 240 (68%) · Google Maps 111 (32%)". */
function Split({ title, a, b }: { title: string; a: { name: string; value: number }; b: { name: string; value: number } }) {
  const total = a.value + b.value;
  const share = (v: number) => (total ? Math.round((v / total) * 100) : 0);
  return (
    <div className="min-w-0">
      <div className="text-[13px] font-semibold text-[#102A43]">{title}</div>
      <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden>
        {total > 0 && <span className="bg-accent" style={{ width: `${(a.value / total) * 100}%` }} />}
        {total > 0 && <span className="bg-amber-400" style={{ width: `${(b.value / total) * 100}%` }} />}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-slate-700">
        <span><i className="mr-1.5 inline-block size-2.5 rounded-full bg-accent" />{a.name}: <b>{num(a.value)}</b> ({share(a.value)}%)</span>
        <span><i className="mr-1.5 inline-block size-2.5 rounded-full bg-amber-400" />{b.name}: <b>{num(b.value)}</b> ({share(b.value)}%)</span>
      </div>
    </div>
  );
}

type Range = { from: string; to: string };
type CompareWith = "before" | "year" | "custom";

/** The same day a year earlier. */
function yearBefore(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.toISOString().slice(0, 10);
}

/** The ready-made choices of dates. Whole months for "last month" and longer, so they compare with whole months. */
function presets(): (Range & { label: string })[] {
  const today = todayIST();
  const latest = latestDay();
  const lastMonthEnd = addDays(addMonthsToFirst(today, 0), -1);
  return [
    { label: "Last 7 days", from: addDays(latest, -6), to: latest },
    { label: "Last 30 days", from: addDays(latest, -29), to: latest },
    { label: "Last month", from: addMonthsToFirst(today, -1), to: lastMonthEnd },
    { label: "Last 3 months", from: addMonthsToFirst(today, -3), to: lastMonthEnd },
    { label: "Last 6 months", from: addMonthsToFirst(today, -6), to: lastMonthEnd },
    { label: "Last 12 months", from: addMonthsToFirst(today, -12), to: lastMonthEnd },
  ];
}

const TAG = "text-[11px] font-bold uppercase tracking-wider text-slate-400";
const WRAP_TH = `${TH} !whitespace-normal align-bottom`;
const CHIP = "h-8 rounded-full px-3 text-[13px] font-semibold transition";
const CHIP_ON = `${CHIP} bg-[#102A43] text-white`;
const CHIP_OFF = `${CHIP} bg-[#102A43]/[0.05] text-[#102A43]/80 hover:bg-[#102A43]/[0.09]`;
const DATE = "h-9 rounded-lg border-0 bg-[#102A43]/[0.05] px-2.5 text-[13px] font-semibold text-[#102A43] outline-none focus:ring-2 focus:ring-[#102A43]/20 [@media(pointer:coarse)]:text-[16px]";

type Own = Range & { cfrom: string; cto: string };

/** A page's address without the website and without tracking bits; Google's own booking links on the listing say so. */
const pagePath = (url: string) => {
  const path = url.replace(/^https?:\/\/[^/]+/, "") || "/";
  return path.includes("rwg_token=") ? `${path.split("?")[0]} (from the Google listing)` : path.split("?")[0] || "/";
};
const COLS = "grid grid-cols-[1.25rem_minmax(0,1fr)_3.5rem_3rem_3.25rem] items-center gap-2 sm:grid-cols-[1.25rem_minmax(0,1fr)_4.5rem_4rem_4rem]";

/** One row of the top searches or top pages; tapping it opens what it is made of: the pages a search opened, or the searches that reached a page. */
function SearchLine({ api, from, to, row, n, page }: { api: string; from: string; to: string; row: SearchRow; n: number; page: boolean }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<SearchRow[] | null>(null);
  const [error, setError] = useState("");
  const toggle = async () => {
    setOpen(!open);
    if (open || rows) return;
    try {
      const res = await fetch(`${api}?from=${from}&to=${to}&${page ? "page" : "query"}=${encodeURIComponent(row.name)}`, { cache: "no-store" });
      const data = (await res.json().catch(() => null)) as { rows?: SearchRow[]; error?: string } | null;
      if (!data?.rows) throw new Error(data?.error || "Could not be read. Try again.");
      setRows(data.rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not be read. Try again.");
      setOpen(false);
    }
  };
  return (
    <li className="border-b border-[#102A43]/[0.05] last:border-0">
      <button type="button" aria-expanded={open} onClick={() => { void toggle(); }} className={`${COLS} w-full py-2 text-left hover:bg-slate-50`}>
        <span className="text-right text-xs font-semibold text-slate-400">{n}</span>
        <span className="truncate text-[13px] font-medium text-slate-900" title={row.name}>{page ? pagePath(row.name) : row.name}</span>
        <span className="text-right text-xs text-slate-600">{num(row.shown)}</span>
        <span className="text-right text-xs text-slate-600">{row.position.toFixed(1)}</span>
        <span className="text-right text-[13px] font-semibold text-[#102A43]">{num(row.clicks)}</span>
      </button>
      {error && <p className="pb-2 pl-8 text-xs text-rose-700">{error}</p>}
      {open && (
        <div className="mb-2 ml-8 rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{page ? "Searches that reached this page" : "Pages this search opened"}</p>
          {!rows ? <p className="py-1 text-xs text-slate-500">Reading…</p> : rows.length === 0 ? <p className="py-1 text-xs text-slate-500">Google lists none (it hides rare searches).</p> : (
            <ul>
              {rows.map((r) => (
                <li key={r.name} className="flex min-w-0 items-center gap-2 py-1 text-xs">
                  <span className="min-w-0 flex-1 truncate text-slate-800" title={r.name}>{page ? r.name : pagePath(r.name)}</span>
                  <span className="shrink-0 text-slate-500">position {r.position.toFixed(1)}</span>
                  <span className="w-16 shrink-0 text-right font-semibold text-[#102A43]">{num(r.clicks)} {r.clicks === 1 ? "click" : "clicks"}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

/** What to work on for SEO, from the website's own searches and the words people used to find the listing. */
function Ideas({ search, words, wordsWhen }: { search: SearchReport; words: SearchedWord[]; wordsWhen: string }) {
  const close = searchesToWorkOn(search.queries);
  const missing = wordsMissingFromSite(words, search.queries);
  if (!close.length && !missing.length) return null;
  const where = (p: number) => (p <= 10 ? "Page 1, lower half" : "Page 2");
  return (
    <div className="grid gap-x-6 border-t border-[#102A43]/[0.06] 2xl:grid-cols-2">
      <div className="min-w-0">
        <p className="px-5 pt-4 text-[13px] font-semibold text-[#102A43]">Searches to work on</p>
        <p className="px-5 text-xs text-slate-500">Google already shows the website for these, but not near the top. Moving them up brings the most new visitors: use them in page titles, headings and new pages.</p>
        {close.length === 0 ? <p className="px-5 py-3 text-[13px] text-slate-500">None in these dates: the website is either at the top or not shown.</p> : (
          <ShowAll items={close} first={10}>
            {(shown) => (
              <table className={`${TABLE} table-fixed`}>
                <thead><tr><th className={`${WRAP_TH} w-[50%]`}>Search</th><th className={WRAP_TH}>Appeared</th><th className={WRAP_TH}>Position now</th></tr></thead>
                <tbody>
                  {shown.map((q) => (
                    <tr key={q.name} className={TR}>
                      <td className={`${TD} truncate font-medium text-slate-900`} title={q.name}>{q.name}</td>
                      <td className={TD}>{num(q.shown)}</td>
                      <td className={TD}>{q.position.toFixed(1)} <span className="block text-[11px] text-slate-400">{where(q.position)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </ShowAll>
        )}
      </div>
      <div className="min-w-0">
        <p className="px-5 pt-4 text-[13px] font-semibold text-[#102A43]">Suggested words for the website</p>
        <p className="px-5 text-xs text-slate-500">People typed these on Google to find the listing ({wordsWhen}), but the website is not on page one for them. These are local searches, from people who saw the listing.</p>
        {missing.length === 0 ? <p className="px-5 py-3 text-[13px] text-slate-500">The website already shows on page one for every word people used to find the listing.</p> : (
          <ShowAll items={missing} first={10}>
            {(shown) => (
              <table className={`${TABLE} table-fixed`}>
                <thead><tr><th className={`${WRAP_TH} w-[50%]`}>Searched words</th><th className={WRAP_TH}>Saw the listing</th><th className={WRAP_TH}>Website now</th></tr></thead>
                <tbody>
                  {shown.map((w) => (
                    <tr key={w.keyword} className={TR}>
                      <td className={`${TD} truncate font-medium text-slate-900`} title={w.keyword}>{w.keyword}</td>
                      <td className={TD}>{w.under ? `under ${w.count}` : num(w.count)}</td>
                      <td className={TD}>{w.site ? `Position ${w.site.position.toFixed(1)}` : <span className="text-rose-700">Not shown</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </ShowAll>
        )}
      </div>
    </div>
  );
}

/** The first few of a long list, and a button for the rest. */
function ShowAll<T>({ items, first, children }: { items: T[]; first: number; children: (shown: T[]) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <>
      {children(all ? items : items.slice(0, first))}
      {items.length > first && (
        <button type="button" onClick={() => setAll(!all)} className="mx-5 mb-4 mt-1 text-xs font-semibold text-accent hover:underline">
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </>
  );
}

const siteName = (site: string) => site.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");

/** The client's website in Google Search, from Google Search Console: its own read-only Google connection, made with a link. */
function WebsiteSearch({ b, from, to, cfrom, cto, words, wordsWhen }: { b: ReviewBusiness; from: string; to: string; cfrom: string; cto: string; words: SearchedWord[]; wordsWhen: string }) {
  const [search, setSearch] = useState<SearchReport | null>(null);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const api = `/api/admin/businesses/${b.id}/search-console`;
  const asked = useRef(0);
  const load = useCallback(async () => {
    const mine = ++asked.current;
    try {
      const res = await fetch(`${api}?from=${from}&to=${to}${cfrom ? `&cfrom=${cfrom}&cto=${cto}` : ""}`, { cache: "no-store" });
      const data = (await res.json().catch(() => null)) as { search?: SearchReport; error?: string } | null;
      if (mine !== asked.current) return;
      setSearch(data?.search ?? null);
      setError(data?.search ? "" : data?.error || "Google Search Console could not be read. Try again.");
    } catch {
      if (mine === asked.current) setError("Google Search Console could not be read. Try again.");
    }
  }, [api, from, to, cfrom, cto]);
  useEffect(() => { void load(); }, [load]);

  /** Sends a change, then reads the panel again. */
  const send = async (method: "POST" | "PATCH" | "DELETE", body?: object) => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(api, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const data = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!res.ok) throw new Error(data?.error || "That did not work. Try again.");
      if (method === "POST") { setLink(data?.url ?? ""); setCopied(false); } else { setLink(""); await load(); }
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const title = "Website in Google Search";
  if (!search) return <Panel title={title}>{error ? <div className="px-5 pb-5"><Problem message={error} /></div> : <p className="px-5 py-6 text-sm text-slate-500">Reading Google Search Console…</p>}</Panel>;

  if (!search.connected) {
    return (
      <Panel title={title}>
        <div className="space-y-3 px-5 py-5 text-[13px] text-slate-600">
          <p>
            This shows how often the client’s <b className="text-[#102A43]">website</b> came up in Google Search and was clicked, from Google Search Console.
            The Google connection link on Overview asks for this too, so a client connected from now on gets it with the same Allow.
            A client connected earlier can get it without touching the listing: send the link below to whoever has the website in Search Console.
          </p>
          {!search.configured ? <Problem message="The Google connection keys are not set on this site yet, so a link cannot be made." /> : link ? (
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <input readOnly aria-label="Connection link" value={link} onFocus={(e) => e.target.select()} className={`${DATE} min-w-0 flex-1 font-normal`} />
              <button type="button" className={CHIP_OFF} onClick={() => { navigator.clipboard.writeText(link).then(() => setCopied(true), () => setError("Copying did not work here: select the link and copy it.")); }}>{copied ? "Copied" : "Copy link"}</button>
              <a href={link} target="_blank" rel="noreferrer" className={CHIP_ON + " inline-flex items-center"}>Open it myself</a>
              <button type="button" className={CHIP_OFF} onClick={() => { void load(); }}>I have connected, check</button>
              <span className="basis-full text-xs text-slate-500">The link works once and for 24 hours.</span>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => { void send("POST"); }} className={`${PRIMARY} h-9 rounded-lg px-4 text-[13px] shadow-none`}>{busy ? "Making the link…" : "Get the connection link"}</button>
          )}
          {error && <Problem message={error} />}
        </div>
      </Panel>
    );
  }

  const { now, before } = search;
  const rate = (t: { clicks: number; shown: number }) => (t.shown ? (t.clicks / t.shown) * 100 : 0);
  const tiles = now ? [
    { label: "Clicks to the website", value: num(now.clicks), moved: before ? change(now.clicks, before.clicks) : null, was: before ? num(before.clicks) : "" },
    { label: "Times the website appeared in Google", value: num(now.shown), moved: before ? change(now.shown, before.shown) : null, was: before ? num(before.shown) : "" },
    { label: "Clicks for every 100 appearances", value: rate(now).toFixed(1), moved: null, was: before ? rate(before).toFixed(1) : "" },
    { label: "Average position (1 is the top result)", value: now.position ? now.position.toFixed(1) : "–", moved: null, was: before?.position ? before.position.toFixed(1) : "" },
  ] : [];
  const list = (heading: string, sub: string, rows: SearchReport["queries"], page = false) => (
    <div className="min-w-0">
      <p className="px-5 pt-4 text-[13px] font-semibold text-[#102A43]">{heading}</p>
      <p className="px-5 text-xs text-slate-500">{sub}</p>
      {rows.length === 0 ? <p className="px-5 py-3 text-[13px] text-slate-500">Nothing in these dates.</p> : (
        <ShowAll items={rows} first={10}>
          {(shown) => (
            <div className="px-5 pt-2">
              <div className={`${COLS} border-b border-[#102A43]/[0.08] pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400`}>
                <span /><span>{page ? "Page" : "Search"}</span><span className="text-right">Appeared</span><span className="text-right">Position</span><span className="text-right">Clicks</span>
              </div>
              <ul>{shown.map((r, i) => <SearchLine key={r.name} api={api} from={from} to={to} row={r} n={i + 1} page={page} />)}</ul>
            </div>
          )}
        </ShowAll>
      )}
    </div>
  );
  const deviceWord: Record<string, string> = { MOBILE: "Phone", DESKTOP: "Computer", TABLET: "Tablet" };
  const deviceClicks = Math.max(1, search.devices.reduce((t, d) => t + d.clicks, 0));
  return (
    <Panel title={title} actions={search.site ? <span className="text-xs font-semibold text-slate-500">{siteName(search.site)}</span> : undefined}>
      {search.problem ? <div className="px-5 pb-2"><Problem message={search.problem} /></div> : !search.site ? (
        <p className="px-5 pt-5 text-[13px] text-slate-600">{search.sites.length ? "This Google account has more than one website. Choose the client’s website below." : "This Google account has no website in Search Console. Add and verify the website there, or connect another Google account."}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-px bg-[#102A43]/[0.06] lg:grid-cols-4">
            {tiles.map((t) => {
              const Icon = t.moved ? WAY[t.moved.way].icon : Minus;
              return (
                <div key={t.label} className="min-w-0 bg-white px-5 py-4">
                  <p className="flex flex-wrap items-center gap-2 text-[26px] font-semibold leading-none tracking-tight text-[#102A43]">
                    {t.value}
                    {t.moved && <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${WAY[t.moved.way].pill}`}><Icon size={12} />{t.moved.text}</span>}
                  </p>
                  <p className="mt-1.5 text-[13px] font-semibold text-[#102A43]">{t.label}</p>
                  {t.was && <p className="text-xs text-slate-500">was {t.was}</p>}
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-1 border-t border-[#102A43]/[0.06] 2xl:grid-cols-2">
            {list("What people typed in Google", "The searches where the website came up, most clicks first. Tap one to see which pages it opened.", search.queries)}
            {list("Pages people opened from Google", "The website’s pages that got visitors from Google, most clicks first. Tap one to see what people searched to reach it.", search.pages, true)}
          </div>
          <Ideas search={search} words={words} wordsWhen={wordsWhen} />
          {search.countries.length > 0 && (
            <div className="border-t border-[#102A43]/[0.06] px-5 py-4">
              <p className="text-[13px] font-semibold text-[#102A43]">Clicks by country</p>
              <p className="text-xs text-slate-500">Google gives the country only, never the city, for website searches.</p>
              <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-slate-600">
                {search.countries.map((c) => <li key={c.name}>{countryName(c.name)}: <b className="text-[#102A43]">{num(c.clicks)}</b> <span className="text-xs text-slate-400">({num(c.shown)} appeared)</span></li>)}
              </ul>
            </div>
          )}
          {search.devices.length > 0 && (
            <div className="border-t border-[#102A43]/[0.06] px-5 py-4">
              <p className="text-[13px] font-semibold text-[#102A43]">Clicks by device</p>
              <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                {search.devices.map((d, i) => <span key={d.name} style={{ width: `${(d.clicks / deviceClicks) * 100}%` }} className={["bg-accent", "bg-amber-400", "bg-emerald-500"][i % 3]} />)}
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-slate-600">
                {search.devices.map((d, i) => (
                  <li key={d.name} className="flex items-center gap-1.5">
                    <i className={`inline-block size-2 rounded-full ${["bg-accent", "bg-amber-400", "bg-emerald-500"][i % 3]}`} />
                    {deviceWord[d.name] ?? d.name}: <b className="text-[#102A43]">{num(d.clicks)}</b> ({Math.round((d.clicks / deviceClicks) * 100)}%)
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="border-t border-[#102A43]/[0.06] px-5 py-3 text-xs leading-relaxed text-slate-500">
            <b>Appeared</b>: how many times the website showed in Google’s results for that search, even if nobody clicked. <b>Position</b>: where it showed on average, 1 is the top result and 10 the bottom of the first page.
            The two lists are separate: a search and the page next to it are not a pair. The average position at the top covers every search, so searches for client names (where the site is further down) pull it lower.
          </p>
        </>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-[#102A43]/[0.06] px-5 py-3 text-xs text-slate-500">
        {search.sites.length > 1 && (
          <select aria-label="Client’s website" value={search.site} disabled={busy} onChange={(e) => { void send("PATCH", { site: e.target.value }); }} className={`${DATE} h-8 max-w-full text-xs`}>
            {!search.site && <option value="">Choose the website</option>}
            {search.sites.map((s) => <option key={s} value={s}>{siteName(s)}</option>)}
          </select>
        )}
        <span className="min-w-0 flex-1">Google Search Console numbers for the website, about two days behind.</span>
        <button type="button" disabled={busy} className="font-semibold text-rose-700 hover:underline disabled:opacity-60"
          onClick={() => { if (window.confirm("Remove the Google Search Console connection for this client? The listing connection stays.")) void send("DELETE"); }}>
          Remove connection
        </button>
      </div>
      {error && <div className="px-5 pb-4"><Problem message={error} /></div>}
    </Panel>
  );
}

/** The slower parts of the page: each month on its own, the reviews, what the listing is missing, and the searched words that moved. */
function More({ b, extras, error }: { b: ReviewBusiness; extras: PerformanceExtras | null; error: string }) {
  if (error) return <section className={`${CARD} px-5 pb-5`}><Problem message={error} /></section>;
  if (!extras) return <section className={`${CARD} px-6 py-8 text-center text-sm text-slate-500`}>Reading the months, reviews and listing check from Google…</section>;
  const { months, reviews, listing, moves } = extras;
  const best = Math.max(1, ...months.map((m) => m.views));
  const done = listing ? listing.checks.filter((c) => c.done).length : 0;
  const mostStars = reviews ? Math.max(1, ...reviews.stars) : 1;
  const waiting = reviews ? reviews.read - reviews.replied : 0;
  return (
    <>
      <Panel title="Month by month" count={months.length || undefined}>
        {extras.monthsProblem ? <div className="px-5 pb-5"><Problem message={extras.monthsProblem} /></div> : (
          <>
            <table className={`${TABLE} table-fixed`}>
              <thead>
                <tr>
                  <th className={WRAP_TH}>Month</th>
                  <th className={WRAP_TH}>Views on Google</th>
                  <th className={WRAP_TH}>Leads (all taps)</th>
                  <th className={`${WRAP_TH} hidden sm:table-cell`}>Call taps</th>
                  <th className={`${WRAP_TH} hidden sm:table-cell`}>Direction taps</th>
                  <th className={`${WRAP_TH} hidden sm:table-cell`}>Website taps</th>
                  <th className={WRAP_TH}>Score</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m, i) => {
                  const older = months[i + 1];
                  const moved = older ? change(m.views, older.views) : null;
                  const Icon = moved ? WAY[moved.way].icon : Minus;
                  return (
                    <tr key={m.month} className={TR}>
                      <td className={`${TD} !whitespace-normal font-semibold text-[#102A43]`}>{monthName(`${m.month}-01`, true)}</td>
                      <td className={`${TD} !whitespace-normal`}>
                        <span className="font-semibold text-[#102A43]">{num(m.views)}</span>
                        {moved && <span className={`ml-1.5 inline-flex items-center text-xs font-semibold ${WAY[moved.way].text}`}><Icon size={12} />{moved.way === "flat" ? "" : moved.text}</span>}
                        <span className="mt-1 block h-1 overflow-hidden rounded-full bg-slate-100" aria-hidden><span className="block h-full rounded-full bg-accent" style={{ width: `${(m.views / best) * 100}%` }} /></span>
                      </td>
                      <td className={`${TD} !whitespace-normal font-semibold text-[#102A43]`}>{num(m.leads)}</td>
                      <td className={`${TD} hidden sm:table-cell`}>{num(m.calls)}</td>
                      <td className={`${TD} hidden sm:table-cell`}>{num(m.directions)}</td>
                      <td className={`${TD} hidden sm:table-cell`}>{num(m.website)}</td>
                      <td className={`${TD} !whitespace-normal`}>
                        {m.score === null ? <span className="text-slate-400">–</span> : (
                          <><b style={{ color: bandOf(m.score).colour }}>{m.score}</b> <span className="text-xs text-slate-500">{bandOf(m.score).word}</span></>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="border-t border-[#102A43]/[0.06] px-5 py-3 text-xs text-slate-500">The client’s Google listing (the business box on Google Maps and Search), the last six full months, newest first. Views: people who saw the listing. Leads: people who tapped Call, Directions, Website or Message on it. The arrow and score compare each month with the month before.</p>
          </>
        )}
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Google reviews" actions={hasReviewReplies(b) ? <Link href={clientPath(b.id, "replies")} className="text-xs font-semibold text-accent hover:underline">Open auto-replies</Link> : undefined}>
          {extras.reviewsProblem || !reviews ? <div className="px-5 pb-5"><Problem message={extras.reviewsProblem || "The reviews could not be read."} /></div> : (
            <div className="space-y-5 px-5 py-5">
              <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
                <div>
                  <p className={TAG}>Rating</p>
                  <p className="mt-1 flex items-center gap-1.5 text-[32px] font-semibold leading-none tracking-tight text-[#102A43]">{reviews.average ? reviews.average.toFixed(1) : "–"}<Star size={20} className="fill-amber-400 text-amber-400" /></p>
                </div>
                <div><p className={TAG}>Reviews</p><p className="mt-1 text-xl font-semibold text-[#102A43]">{num(reviews.total)}</p></div>
                <div><p className={TAG}>New in these dates</p><p className="mt-1 text-xl font-semibold text-[#102A43]">{num(reviews.fresh)} <span className="text-xs font-normal text-slate-500">was {num(reviews.freshBefore)}</span></p></div>
                <div><p className={TAG}>Replied to</p><p className="mt-1 text-xl font-semibold text-[#102A43]">{reviews.read ? Math.round((reviews.replied / reviews.read) * 100) : 0}% <span className="text-xs font-normal text-slate-500">{num(reviews.replied)} of {num(reviews.read)}</span></p></div>
              </div>
              <ul className="space-y-1.5">
                {[5, 4, 3, 2, 1].map((n) => (
                  <li key={n} className="flex items-center gap-3 text-[13px]">
                    <span className="w-12 shrink-0 text-slate-600">{n} star</span>
                    <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden><span className="block h-full rounded-full bg-amber-400" style={{ width: `${(reviews.stars[n - 1] / mostStars) * 100}%` }} /></span>
                    <span className="w-8 shrink-0 text-right font-semibold text-[#102A43]">{num(reviews.stars[n - 1])}</span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-[#102A43]/[0.06] pt-4">
                <p className="text-[13px] font-semibold text-[#102A43]">{waiting ? `${num(waiting)} waiting for a reply` : "Every review has a reply"}</p>
                {reviews.waiting.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {reviews.waiting.map((w, i) => (
                      <li key={i} className="flex min-w-0 items-center gap-2 text-[13px] text-slate-600">
                        <span className="min-w-0 flex-1 truncate">{w.name}</span>
                        <span className="shrink-0 font-semibold text-amber-600">{w.stars}★</span>
                        <span className="shrink-0 text-xs text-slate-500">{dayName(w.day, true)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </Panel>

        <Panel title="Listing check" actions={listing ? <span className="text-xs font-semibold text-slate-500">{done} of {listing.checks.length} done</span> : undefined}>
          {extras.listingProblem || !listing ? <div className="px-5 pb-5"><Problem message={extras.listingProblem || "The listing could not be read."} /></div> : (
            <>
              <ul className="px-5 py-3">
                {listing.checks.map((c) => (
                  <li key={c.label} className="flex gap-3 border-b border-[#102A43]/[0.05] py-2.5 last:border-0">
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${c.done ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"}`}>{c.done ? <Check size={13} /> : <X size={13} />}</span>
                    <span className="min-w-0 text-[13px]">
                      <span className="font-semibold text-[#102A43]">{c.label}</span>
                      {!c.done && <span className="block text-slate-600">{c.tip}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="border-t border-[#102A43]/[0.06] px-5 py-3 text-[13px] text-slate-600">
                {listing.photos === null ? "Photos could not be counted." : <><b>{num(listing.photos)}</b> {listing.photos === 1 ? "photo" : "photos"}{listing.newestPhoto ? `, newest on ${dayName(listing.newestPhoto, true)}` : ""}.</>}{" "}
                {listing.postsInDates === null ? "Posts could not be read." : <><b>{num(listing.postsInDates)}</b> {listing.postsInDates === 1 ? "post" : "posts"} in these dates{listing.newestPost ? `, last one on ${dayName(listing.newestPost, true)}` : ""}.</>}
              </p>
            </>
          )}
        </Panel>
      </div>

      <Panel title={`Searched words, ${monthName(`${extras.movesMonth}-01`, true)} against ${monthName(addMonthsToFirst(`${extras.movesMonth}-01`, -1), true)}`} count={moves.length || undefined}>
        {extras.movesProblem ? <div className="px-5 pb-5"><Problem message={extras.movesProblem} /></div> : moves.length === 0 ? (
          <Empty icon={Search} title="No searched words yet" sub="Google lists the words once enough people have found the listing by searching." />
        ) : (
          <>
            <p className="px-5 pt-3 text-xs text-slate-500">What people typed on Google before they saw the listing, in the last two full months. “Under 15” means Google saw it but does not give an exact number below 15; “–” means it was not searched that month.</p>
            <ShowAll items={moves} first={15}>
              {(shown) => (
                <table className={`${TABLE} table-fixed`}>
                  <thead>
                    <tr>
                      <th className={`${WRAP_TH} w-[46%]`}>Searched words</th>
                      <th className={WRAP_TH}>{monthName(`${extras.movesMonth}-01`)}</th>
                      <th className={WRAP_TH}>{monthName(addMonthsToFirst(`${extras.movesMonth}-01`, -1))}</th>
                      <th className={WRAP_TH}>Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((w) => {
                      const cell = (count: number, under: boolean) => (!count ? "–" : under ? `under ${count}` : num(count));
                      const exact = !w.nowUnder && !w.wasUnder && w.now > 0 && w.was > 0;
                      const said = !w.was && w.now ? { text: "New", tone: "text-emerald-700" }
                        : !w.now && w.was ? { text: "Not searched", tone: "text-rose-700" }
                        : exact && w.now !== w.was ? { text: `${w.now > w.was ? "+" : "−"}${num(Math.abs(w.now - w.was))}`, tone: w.now > w.was ? "text-emerald-700" : "text-rose-700" }
                        : w.nowUnder !== w.wasUnder ? { text: w.nowUnder ? "Fewer" : "More", tone: w.nowUnder ? "text-rose-700" : "text-emerald-700" }
                        : { text: "Same", tone: "text-slate-500" };
                      return (
                        <tr key={w.keyword} className={TR}>
                          <td className={`${TD} truncate font-medium text-slate-900`} title={w.keyword}>{w.keyword}</td>
                          <td className={`${TD} font-semibold text-[#102A43]`}>{cell(w.now, w.nowUnder)}</td>
                          <td className={TD}>{cell(w.was, w.wasUnder)}</td>
                          <td className={`${TD} font-semibold ${said.tone}`}>{said.text}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </ShowAll>
          </>
        )}
      </Panel>
    </>
  );
}

/** Google's own numbers for the client's listing between any two dates, against other dates, with our score and what people searched. */
export default function PerformanceTab({ b }: { b: ReviewBusiness }) {
  const choices = presets();
  // One choice of dates at a time: a ready-made one, or "own" with the dates typed in the one form below.
  const [pick, setPick] = useState<number | "own">(2);
  const [own, setOwn] = useState<Own | null>(null);
  const [draft, setDraft] = useState<Own>({ from: choices[2].from, to: choices[2].to, cfrom: "", cto: "" });
  // Ready-made dates are compared with the time just before, or with the same dates a year ago.
  const [lastYear, setLastYear] = useState(false);
  const [metric, setMetric] = useState("views");
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [extras, setExtras] = useState<PerformanceExtras | null>(null);
  const [extrasError, setExtrasError] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const range: Range = pick === "own" && own ? { from: own.from, to: own.to } : choices[pick === "own" ? 2 : pick];
  const yearAgo = { from: yearBefore(range.from), to: yearBefore(range.to) };
  const yearAgoKept = yearAgo.from >= earliestDay();
  const against: Range | null = pick === "own" ? (own?.cfrom && own.cto ? { from: own.cfrom, to: own.cto } : null) : lastYear && yearAgoKept ? yearAgo : null;
  const [from, to, cfrom, cto] = [range.from, range.to, against?.from ?? "", against?.to ?? ""];

  // Only the newest request counts: an answer for dates chosen earlier must not replace the ones on screen.
  const asked = useRef(0);
  const load = useCallback(async () => {
    const mine = ++asked.current;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/businesses/${b.id}/performance?from=${from}&to=${to}${cfrom ? `&cfrom=${cfrom}&cto=${cto}` : ""}`, { cache: "no-store" });
      const data = (await res.json().catch(() => null)) as { report?: PerformanceReport; error?: string } | null;
      if (!res.ok || !data?.report) throw new Error(data?.error || "Google's numbers could not be read. Try again.");
      if (mine === asked.current) setReport(data.report);
    } catch (e) {
      if (mine === asked.current) setError(e instanceof Error ? e.message : "Google's numbers could not be read. Try again.");
    } finally {
      if (mine === asked.current) setLoading(false);
    }
    // The slower parts come after, so the numbers above never wait for them.
    try {
      const res = await fetch(`/api/admin/businesses/${b.id}/performance/extras?from=${from}&to=${to}`, { cache: "no-store" });
      const data = (await res.json().catch(() => null)) as { extras?: PerformanceExtras; error?: string } | null;
      if (mine !== asked.current) return;
      setExtras(data?.extras ?? null);
      setExtrasError(data?.extras ? "" : data?.error || "The rest of the page could not be read. Press Reload.");
    } catch {
      if (mine === asked.current) setExtrasError("The rest of the page could not be read. Press Reload.");
    }
  }, [b.id, from, to, cfrom, cto]);
  useEffect(() => { void load(); }, [load]);

  const yesterday = addDays(todayIST(), -1);
  const connection = clientPath(b.id);
  const head = (
    <section className={`${CARD} px-4 py-3 sm:px-5`}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Dates to show">
          {choices.map((p, i) => (
            <button key={p.label} type="button" aria-pressed={pick === i} onClick={() => setPick(i)} className={pick === i ? CHIP_ON : CHIP_OFF}>{p.label}</button>
          ))}
          <button type="button" aria-pressed={pick === "own"} className={pick === "own" ? CHIP_ON : CHIP_OFF}
            onClick={() => { if (!own) setDraft({ ...range, cfrom: "", cto: "" }); setPick("own"); }}>
            My own dates
          </button>
        </div>
        <Link href={`${connection}/performance/report?from=${from}&to=${to}${cfrom ? `&cfrom=${cfrom}&cto=${cto}` : ""}`}
          className={`${CHIP_ON} ml-auto inline-flex items-center gap-1.5`}>
          <FileText size={14} /> Client report
        </Link>
        <button type="button" onClick={load} disabled={loading} aria-label="Reload" title="Reload" className={`${CHIP_OFF} inline-flex items-center gap-1.5 disabled:opacity-60`}>
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> <span className="hidden sm:inline">{loading ? "Reading…" : "Reload"}</span>
        </button>
      </div>
      {pick === "own" ? (
        // The one form on this page: the dates to show, and (only if wanted) the dates to compare them with.
        <form className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#102A43]/[0.06] pt-3 text-[13px] text-slate-600"
          onSubmit={(e) => { e.preventDefault(); if (Boolean(draft.cfrom) !== Boolean(draft.cto)) return; setOwn(draft); }}>
          <span className="font-semibold text-[#102A43]">Show</span>
          <input aria-label="From" id="perf-from" type="date" required min={earliestDay()} max={draft.to || yesterday} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} className={DATE} />
          <span>to</span>
          <input aria-label="To" id="perf-to" type="date" required min={draft.from || earliestDay()} max={yesterday} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} className={DATE} />
          <span className="font-semibold text-amber-600 sm:ml-2">against</span>
          <input aria-label="Compare from" id="perf-cfrom" type="date" required={Boolean(draft.cto)} min={earliestDay()} max={draft.cto || yesterday} value={draft.cfrom} onChange={(e) => setDraft({ ...draft, cfrom: e.target.value })} className={DATE} />
          <span>to</span>
          <input aria-label="Compare to" id="perf-cto" type="date" required={Boolean(draft.cfrom)} min={draft.cfrom || earliestDay()} max={yesterday} value={draft.cto} onChange={(e) => setDraft({ ...draft, cto: e.target.value })} className={DATE} />
          <button type="submit" disabled={loading} className={`${PRIMARY} h-9 rounded-lg px-4 text-[13px] shadow-none`}>Show</button>
          <span className="basis-full text-xs text-slate-500">Leave the two “against” dates empty to compare with the time just before.</span>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#102A43]/[0.06] pt-3">
          <span className={TAG}>Compared with</span>
          <button type="button" aria-pressed={!(lastYear && yearAgoKept)} onClick={() => setLastYear(false)} className={!(lastYear && yearAgoKept) ? CHIP_ON : CHIP_OFF}>The time just before</button>
          <button type="button" aria-pressed={lastYear && yearAgoKept} disabled={!yearAgoKept} onClick={() => setLastYear(true)}
            title={yearAgoKept ? undefined : "Google does not keep numbers that far back"} className={`${lastYear && yearAgoKept ? CHIP_ON : CHIP_OFF} disabled:opacity-40`}>
            Same dates last year
          </button>
        </div>
      )}
    </section>
  );

  if (loading && !report) return <>{head}<section className={`${CARD} px-6 py-14 text-center text-sm text-slate-500`}>Reading the numbers from Google…</section></>;
  if (!report) {
    return (
      <>
        {head}
        <section className={`${CARD} px-5 pb-5`}>
          <Problem message={error} />
          <Link href={connection} className={`${OUTLINE} mt-4`}>Open the Google connection</Link>
        </section>
      </>
    );
  }

  const { days, before } = report;
  const compared = before.length > 0;
  const chosen = METRICS.find((m) => m.id === metric) ?? METRICS[0];
  const span = daysBetween(report.from, report.to);
  const by = wholeMonths(report.from, report.to) >= 3 ? "month" : span <= 45 ? "day" : "week";
  const views = sum(days, viewsOf);
  const nothing = views === 0 && sum(days, leadsOf) === 0;
  const mobile = sum(days, (d) => d.mobile);
  const thisName = rangeName(report.from, report.to);
  const otherName = rangeName(report.beforeFrom, report.beforeTo);
  const dayCount = (n: number) => `${num(n)} day${n === 1 ? "" : "s"}`;
  const wordsWhen = report.wordsFrom === report.wordsTo ? monthName(report.wordsFrom, true) : `${monthName(report.wordsFrom, true)} to ${monthName(report.wordsTo, true)}`;
  const score = compared && !nothing ? scoreOf(days, before) : null;
  const topWord = Math.max(1, ...report.words.filter((w) => !w.under).map((w) => w.count));

  return (
    <>
      {head}
      <Problem message={error} />
      <div className={`space-y-4 transition-opacity ${loading ? "pointer-events-none opacity-40" : ""}`} aria-busy={loading}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1">
          <h3 className="text-[15px] font-semibold tracking-tight text-[#102A43]">
            {thisName}
            {compared && <span className="font-normal text-slate-500"> against </span>}
            {compared && <span className="text-amber-600">{otherName}</span>}
          </h3>
          <p className="text-xs text-slate-500">
            {compared ? `${dayCount(days.length)} against ${dayCount(before.length)}. ` : "Nothing to compare with: the time just before is further back than Google keeps. "}
            From the client’s Google listing (the business box people see on Google Maps and Search), about three days behind.
          </p>
        </div>

        <div className="grid gap-3 xl:grid-cols-12">
          {/* Our score, in the plain look of the CRM's KPI card: a big figure, then each part with its own thin bar. */}
          <section className={`${CARD} flex min-w-0 flex-col p-5 xl:col-span-4`}>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Gauge size={16} className="text-slate-500" /> Google score</h2>
            {score ? (
              <>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-[40px] font-semibold leading-none tracking-tight" style={{ color: score.band.colour }} aria-label={`Score ${score.total} out of 100, ${score.band.word}`}>{score.total}</span>
                  <span className="text-xs text-slate-500">of 100 · <b className="font-semibold" style={{ color: score.band.colour }}>{score.band.word}</b></span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">How well the listing turned viewers into leads, and whether it is growing. Our own formula, not Google’s.</p>
                <ul className="mt-4 space-y-3">
                  {score.parts.map((part) => (
                    <li key={part.label} className="text-xs">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 truncate text-slate-700">{part.label} <span className="text-slate-400">· {part.note}</span></span>
                        <span className="shrink-0 font-semibold text-slate-900">{Math.round(part.got)}<span className="font-normal text-slate-400"> / {part.max}</span></span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-slate-100" aria-hidden><div className="h-1.5 rounded-full" style={{ width: `${(part.got / part.max) * 100}%`, background: score.band.colour }} /></div>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-3 text-[13px] leading-relaxed text-slate-500">
                {nothing ? "No score yet: Google has no numbers for these dates." : "The score needs other dates to compare with. Choose them in the dates bar above."}
              </p>
            )}
          </section>

          {/* The six numbers. Pressing one puts it on the chart; the chosen one turns dark. */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:col-span-8">
            {METRICS.map((t) => {
              const now = sum(days, t.value);
              const was = sum(before, t.value);
              const c = compared ? change(now, was) : null;
              const on = t.id === chosen.id;
              const Way = c ? WAY[c.way] : null;
              return (
                <button key={t.id} type="button" aria-pressed={on} onClick={() => setMetric(t.id)}
                  className={`flex min-w-0 flex-col rounded-[20px] p-4 text-left transition ${on ? "bg-white shadow-[0_14px_34px_-18px_rgba(16,42,67,0.45)] ring-1 ring-[#102A43]/15" : "bg-white/60 ring-1 ring-[#102A43]/[0.05] hover:bg-white"}`}>
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className={`grid size-8 place-items-center rounded-xl ${on ? "bg-[#102A43] text-white" : "bg-[#102A43]/[0.06] text-[#102A43]/60"}`}><t.icon size={16} strokeWidth={2} /></span>
                    {c && Way && <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${Way.pill}`}><Way.icon size={12} strokeWidth={2.5} />{c.text}</span>}
                  </div>
                  <div className="mt-3 text-[30px] font-semibold leading-none tracking-tight text-[#102A43]">{num(now)}</div>
                  <div className="mt-1.5 text-[13px] font-semibold text-[#102A43]/75">{t.label}</div>
                  {compared && <div className="mt-0.5 text-xs text-slate-500">was {num(was)}</div>}
                </button>
              );
            })}
          </div>
        </div>

        <Panel title={`${chosen.label}, ${by === "day" ? "day by day" : by === "week" ? "week by week" : "month by month"}`}
          actions={!nothing && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
              <span><i className="mr-1.5 inline-block h-1 w-4 rounded bg-accent align-middle" />{thisName}: <b className="text-[#102A43]">{num(sum(days, chosen.value))}</b></span>
              {compared && <span><i className="mr-1.5 inline-block w-4 border-t-[3px] border-dashed border-amber-500 align-middle" />{otherName}: <b className="text-[#102A43]">{num(sum(before, chosen.value))}</b></span>}
            </div>
          )}>
          {nothing ? (
            <Empty icon={Eye} title="Google has no numbers for these dates" sub="A new or unverified listing shows nothing here until Google starts counting. The last three days are also still empty." />
          ) : (
            <div className="px-5 pb-4 pt-5">
              <Lines now={points(days, by, chosen.value)} before={points(before, by, chosen.value)} word={chosen.label} />
              <p className="mt-2 text-xs text-slate-500">
                Move over the chart, or tap it, for the numbers at that point. Press another number above to change the chart.{by === "week" ? " Each point is 7 days; the last one can be shorter." : ""}
              </p>
            </div>
          )}
        </Panel>

        <div className="grid gap-4 lg:grid-cols-12">
          {compared && (
            <Panel title="Side by side" className="lg:col-span-7">
              {/* Fixed columns that wrap their words: the table always fits its box. */}
              <div>
                <table className={`${TABLE} table-fixed`}>
                  <colgroup><col className="w-[31%]" /><col className="w-[22%]" /><col className="w-[22%]" /><col className="w-[25%]" /></colgroup>
                  <thead>
                    <tr>
                      <th className={WRAP_TH}>Number</th>
                      <th className={WRAP_TH}><i className="mr-1.5 inline-block size-2 rounded-full bg-accent" />{thisName}</th>
                      <th className={WRAP_TH}><i className="mr-1.5 inline-block size-2 rounded-full bg-amber-500" />{otherName}</th>
                      <th className={WRAP_TH}>Difference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {METRICS.map((m) => {
                      const [now, was] = [sum(days, m.value), sum(before, m.value)];
                      const gap = now - was;
                      const way = compared ? change(now, was).way : "flat";
                      return (
                        <tr key={m.id} className={TR}>
                          <td className={`${TD} font-semibold text-slate-900`}>{m.label}</td>
                          <td className={`${TD} font-semibold text-slate-900`}>{num(now)}</td>
                          <td className={TD}>{num(was)}</td>
                          <td className={`${TD} font-semibold ${WAY[way].text}`}>
                            {gap === 0 ? "No change" : `${num(Math.abs(gap))} ${gap > 0 ? "more" : "fewer"}${was ? `, ${Math.abs(Math.round((gap / was) * 100))}%` : ""}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {days.length !== before.length && (
                <p className="border-t border-[#102A43]/[0.06] px-5 py-3 text-xs text-slate-500">
                  The two sets of dates are not the same length, so the longer one has a head start. The score above counts per day, so it stays fair.
                </p>
              )}
            </Panel>
          )}
          {!nothing && (
            <Panel title="Where the views came from" className={compared ? "lg:col-span-5" : "lg:col-span-12"}>
              <div className="space-y-6 px-5 py-5">
                <Split title="Google Search or Google Maps" a={{ name: "Google Search", value: sum(days, (d) => d.search) }} b={{ name: "Google Maps", value: sum(days, (d) => d.maps) }} />
                <Split title="Phone or computer" a={{ name: "Phone", value: mobile }} b={{ name: "Computer", value: views - mobile }} />
              </div>
              <p className="border-t border-[#102A43]/[0.06] px-5 py-3 text-[13px] text-slate-600">
                Our work in these dates: <b>{num(report.replies)}</b> {report.replies === 1 ? "reply" : "replies"} to reviews, <b>{num(report.posts)}</b> Google {report.posts === 1 ? "post" : "posts"}.
              </p>
            </Panel>
          )}
        </div>

        <Panel title={`What people searched on Google, ${wordsWhen}`} count={report.words.length || undefined}>
          {report.wordsProblem ? <div className="px-5 pb-5"><Problem message={report.wordsProblem} /></div> : report.words.length === 0 ? (
            <Empty icon={Search} title="No searched words yet" sub="Google lists the words once enough people have found the listing by searching." />
          ) : (
            <>
              <ShowAll items={report.words} first={20}>
              {(shownWords) => (
              <ol className="grid grid-cols-1 gap-x-10 px-5 py-3 md:grid-cols-2">
                {shownWords.map((w, i) => (
                  <li key={w.keyword} className="flex min-w-0 items-center gap-3 border-b border-[#102A43]/[0.05] py-2.5">
                    <span className="w-5 shrink-0 text-right text-xs font-semibold text-slate-400">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-slate-900" title={w.keyword}>{w.keyword}</span>
                      <span className="mt-1 block h-1 overflow-hidden rounded-full bg-slate-100" aria-hidden><span className="block h-full rounded-full bg-accent" style={{ width: `${w.under ? 4 : Math.max(6, (w.count / topWord) * 100)}%`, opacity: w.under ? 0.35 : 1 }} /></span>
                    </span>
                    <span className="shrink-0 text-[13px] font-semibold text-[#102A43]">{w.under ? <span className="font-normal text-slate-500">under {num(w.count)}</span> : num(w.count)}</span>
                  </li>
                ))}
              </ol>
              )}
              </ShowAll>
              <p className="px-5 pb-4 text-xs text-slate-500">The number is how many people saw the listing after typing those words. Google gives it by whole month only. Below 15 Google never gives the exact number, only “under 15”: this cannot be fixed on our side.</p>
            </>
          )}
        </Panel>

        <More b={b} extras={extras} error={extrasError} />

        <WebsiteSearch b={b} from={report.from} to={report.to} cfrom={report.beforeFrom} cto={report.beforeTo} words={report.words} wordsWhen={wordsWhen} />

        <details className={`${CARD} group`}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-[15px] font-semibold tracking-tight text-[#102A43] [&::-webkit-details-marker]:hidden">
            What each number means, and how the score is worked out
            <span className="text-xs font-semibold text-slate-500 group-open:hidden">Show</span><span className="hidden text-xs font-semibold text-slate-500 group-open:inline">Hide</span>
          </summary>
          <dl className="grid gap-x-8 gap-y-4 border-t border-[#102A43]/[0.06] px-5 py-5 md:grid-cols-2">
            {METRICS.map((m) => (
              <div key={m.id} className="flex min-w-0 gap-3">
                <m.icon size={18} strokeWidth={1.8} className="mt-0.5 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <dt className="text-[13px] font-semibold text-[#102A43]">{m.label}</dt>
                  <dd className="mt-0.5 text-[13px] text-slate-600">{m.means}</dd>
                </div>
              </div>
            ))}
          </dl>
          <div className="border-t border-[#102A43]/[0.06] px-5 py-4 text-[13px] leading-relaxed text-slate-600">
            <b className="text-[#102A43]">Google score (out of 100).</b> This is our own formula, not a number from Google.
            Up to 40 points for people who acted: leads divided by views, where 10 leads for every 100 views or better gets all 40.
            Up to 30 points for views and up to 30 for leads, each measured per day against the dates compared with: the same per day gets 15, half again as many or more gets 30, half as many or fewer gets 0.
            80 and above is Strong, 60 to 79 Good, 40 to 59 Average, under 40 Needs work.
          </div>
          <p className="border-t border-[#102A43]/[0.06] px-5 py-3 text-[13px] text-slate-600">
            Everything here is counted by Google on the client’s Google listing (the box with the shop’s name, photos and buttons). Nothing is counted on the client’s own website.
          </p>
        </details>
      </div>
    </>
  );
}
