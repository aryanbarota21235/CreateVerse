"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Eye, Gauge, Globe, MapPin, MessageCircle, Minus, Phone, RefreshCw, Search, Users } from "lucide-react";
import { CARD, PRIMARY } from "@/lib/reviews/look";
import {
  addDays, addMonthsToFirst, dayName, daysBetween, earliestDay, latestDay, leadsOf, monthName, rangeName, viewsOf, wholeMonths,
  type DayNumbers, type PerformanceReport,
} from "@/lib/reviews/performance-types";
import { hasReviewReplies, todayIST, type ReviewBusiness } from "@/lib/reviews/types";
import { Empty, Panel, Problem, TABLE, TD, TH, TR } from "../ui";
import { OUTLINE, clientPath } from "./parts";

const num = (n: number) => n.toLocaleString("en-IN");
const sum = (days: DayNumbers[], value: (d: DayNumbers) => number) => days.reduce((total, d) => total + value(d), 0);

/** The numbers the page shows, each with where Google gets it from, in plain words. */
const METRICS: { id: string; label: string; icon: typeof Eye; value: (d: DayNumbers) => number; means: string }[] = [
  { id: "views", label: "Views", icon: Eye, value: viewsOf,
    means: "People who saw this listing on Google Search or Google Maps. Google counts a person once a day, however many times they look." },
  { id: "leads", label: "Leads", icon: Users, value: leadsOf,
    means: "Our own total, not Google’s: calls, direction requests, website clicks, messages and bookings added together. These are people who did something, not only looked." },
  { id: "calls", label: "Calls", icon: Phone, value: (d) => d.calls,
    means: "Taps on the Call button on the listing. Someone who reads the number and dials it by hand is not counted." },
  { id: "directions", label: "Direction requests", icon: MapPin, value: (d) => d.directions,
    means: "People who pressed the Directions button on the listing, to have Google Maps show them the way to the shop." },
  { id: "website", label: "Website clicks", icon: Globe, value: (d) => d.website,
    means: "Taps on the Website button on the listing. The website is the one saved on the Google listing itself. Visits that reach the site any other way are not counted here." },
  { id: "messages", label: "Messages and bookings", icon: MessageCircle, value: (d) => d.messages + d.bookings,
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

/**
 * Our own score out of 100 for the chosen dates, so one number says how the listing is doing. Not Google's.
 * 40 points: how many of the people who saw the listing did something (10 in 100 or more gets all 40).
 * 30 points each: views and leads per day against the dates compared with (the same gets 15, half again
 * as many or more gets 30, half as many or fewer gets 0). Per day, so dates of different lengths compare fairly.
 */
function scoreOf(days: DayNumbers[], before: DayNumbers[]) {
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
  const band = total >= 80 ? { word: "Strong", colour: "#059669" } : total >= 60 ? { word: "Good", colour: "#0284c7" } : total >= 40 ? { word: "Average", colour: "#d97706" } : { word: "Needs work", colour: "#e11d48" };
  return { total, parts, band };
}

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

// One quiet look for every control in the top bar, so it reads as one line and not a form.
const PICK = "h-9 rounded-lg border-0 bg-[#102A43]/[0.05] px-3 text-[13px] font-semibold text-[#102A43] outline-none transition hover:bg-[#102A43]/[0.08] focus:ring-2 focus:ring-[#102A43]/20 [@media(pointer:coarse)]:text-[16px]";
const WRAP_TH = `${TH} !whitespace-normal align-bottom`;
const TAG = "text-[11px] font-bold uppercase tracking-wider text-slate-400";
const GO = `${PRIMARY} h-9 rounded-lg px-3.5 text-[13px] shadow-none`;

/** Google's own numbers for the client's listing between any two dates, against other dates, with our score and what people searched. */
export default function PerformanceTab({ b }: { b: ReviewBusiness }) {
  const [range, setRange] = useState<Range>(() => { const p = presets()[2]; return { from: p.from, to: p.to }; });
  const [draft, setDraft] = useState<Range>(range);
  const [ownDates, setOwnDates] = useState(false);
  // What to compare with: the time just before, the same dates a year ago, or dates typed in.
  const [compareWith, setCompareWith] = useState<CompareWith>("before");
  const [other, setOther] = useState<Range>({ from: "", to: "" });
  const [otherDraft, setOtherDraft] = useState<Range>({ from: "", to: "" });
  const [metric, setMetric] = useState("views");
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  // Only the newest request counts: an answer for dates chosen earlier must not replace the ones on screen.
  const asked = useRef(0);
  const load = useCallback(async (r: Range, c: Range | null) => {
    const mine = ++asked.current;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/businesses/${b.id}/performance?from=${r.from}&to=${r.to}${c ? `&cfrom=${c.from}&cto=${c.to}` : ""}`, { cache: "no-store" });
      const data = (await res.json().catch(() => null)) as { report?: PerformanceReport; error?: string } | null;
      if (!res.ok || !data?.report) throw new Error(data?.error || "Google's numbers could not be read. Try again.");
      if (mine === asked.current) setReport(data.report);
    } catch (e) {
      if (mine === asked.current) setError(e instanceof Error ? e.message : "Google's numbers could not be read. Try again.");
    } finally {
      if (mine === asked.current) setLoading(false);
    }
  }, [b.id]);

  const yearAgo = { from: yearBefore(range.from), to: yearBefore(range.to) };
  const yearAgoKept = yearAgo.from >= earliestDay();
  // A year ago can be further back than Google keeps (for the longest choices of dates): then the time just before is used.
  const comparing: CompareWith = compareWith === "year" && !yearAgoKept ? "before" : compareWith;
  const against = comparing === "year" ? yearAgo : comparing === "custom" && other.from && other.to ? other : null;
  const [againstFrom, againstTo] = [against?.from ?? "", against?.to ?? ""];
  useEffect(() => { void load(range, againstFrom ? { from: againstFrom, to: againstTo } : null); }, [load, range, againstFrom, againstTo]);

  const choices = presets();
  const picked = ownDates ? -1 : choices.findIndex((p) => p.from === range.from && p.to === range.to);
  const yesterday = addDays(todayIST(), -1);
  const connection = clientPath(b.id, hasReviewReplies(b) ? "replies" : "posts");
  const head = (
    <section className={`${CARD} px-4 py-3 sm:px-5`}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <label className="flex items-center gap-2">
          <span className={TAG}>Dates</span>
          <select aria-label="Dates to show" className={PICK} value={picked < 0 ? "own" : String(picked)}
            onChange={(e) => {
              if (e.target.value === "own") { setOwnDates(true); setDraft(range); return; }
              const p = choices[Number(e.target.value)];
              setOwnDates(false); setDraft({ from: p.from, to: p.to }); setRange({ from: p.from, to: p.to });
            }}>
            {choices.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
            <option value="own">Dates I choose</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className={TAG}>Compare with</span>
          <select aria-label="Dates to compare with" className={PICK} value={comparing}
            onChange={(e) => { const id = e.target.value as CompareWith; setCompareWith(id); if (id === "custom" && !otherDraft.from) setOtherDraft(yearAgoKept ? yearAgo : { from: "", to: "" }); }}>
            <option value="before">The time just before</option>
            <option value="year" disabled={!yearAgoKept}>The same dates a year ago{yearAgoKept ? "" : " (too far back)"}</option>
            <option value="custom">Dates I choose</option>
          </select>
        </label>
        <button type="button" onClick={() => load(range, against)} disabled={loading} className={`${PICK} ml-auto inline-flex items-center gap-2 disabled:opacity-60`}>
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> {loading ? "Reading Google…" : "Reload"}
        </button>
      </div>
      {picked < 0 && (
        <form className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#102A43]/[0.06] pt-3" onSubmit={(e) => { e.preventDefault(); setRange(draft); }}>
          <span className={`${TAG} w-24`}>Show from</span>
          <input aria-label="From" id="perf-from" type="date" required min={earliestDay()} max={draft.to || yesterday} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} className={PICK} />
          <span className="text-[13px] text-slate-500">to</span>
          <input aria-label="To" id="perf-to" type="date" required min={draft.from || earliestDay()} max={yesterday} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} className={PICK} />
          <button type="submit" disabled={loading} className={GO}>Show</button>
        </form>
      )}
      {comparing === "custom" && (
        <form className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#102A43]/[0.06] pt-3" onSubmit={(e) => { e.preventDefault(); setOther(otherDraft); }}>
          <span className={`${TAG} w-24`}>Compare from</span>
          <input aria-label="Compare from" id="perf-cfrom" type="date" required min={earliestDay()} max={otherDraft.to || yesterday} value={otherDraft.from} onChange={(e) => setOtherDraft({ ...otherDraft, from: e.target.value })} className={PICK} />
          <span className="text-[13px] text-slate-500">to</span>
          <input aria-label="Compare to" id="perf-cto" type="date" required min={otherDraft.from || earliestDay()} max={yesterday} value={otherDraft.to} onChange={(e) => setOtherDraft({ ...otherDraft, to: e.target.value })} className={PICK} />
          <button type="submit" disabled={loading} className={GO}>Compare</button>
          {!other.from && <span className="text-xs text-slate-500">Until you press Compare, the time just before is used.</span>}
        </form>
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
            Google’s own numbers, about three days behind.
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
                {nothing ? "No score yet: Google has no numbers for these dates." : "The score needs other dates to compare with. Choose them in “Compare with” above."}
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
              <ol className="grid grid-cols-1 gap-x-10 px-5 py-3 md:grid-cols-2">
                {report.words.map((w, i) => (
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
              <p className="px-5 pb-4 text-xs text-slate-500">The number is how many people saw this listing after typing those words. Google gives it by whole month only, and hides exact counts under 15.</p>
            </>
          )}
        </Panel>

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
