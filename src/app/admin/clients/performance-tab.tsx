"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, Globe, MapPin, MessageCircle, Phone, RefreshCw, Search, Users } from "lucide-react";
import { CARD, FIELD, LABEL, PRIMARY } from "@/lib/reviews/look";
import {
  addDays, addMonthsToFirst, dayName, daysBetween, earliestDay, latestDay, leadsOf, monthName, rangeName, viewsOf, wholeMonths,
  type DayNumbers, type PerformanceReport,
} from "@/lib/reviews/performance-types";
import { hasReviewReplies, todayIST, type ReviewBusiness } from "@/lib/reviews/types";
import { Empty, Panel, Problem, TABLE, TD, TH, TR, type Tone } from "../ui";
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
    means: "Chats started from the listing, and bookings made with a Book button on it. Most listings have neither, so this is usually 0." },
];

/** "Up 12% (was 310)", in words, with the colour that goes with it. "Was" is the number in the dates compared with. */
function change(now: number, before: number): { text: string; tone: Tone } {
  if (!before) return { text: now ? "Was 0" : "Was 0 too", tone: "plain" };
  const pct = Math.round(((now - before) / before) * 100);
  if (now === before) return { text: `Same (was ${num(before)})`, tone: "plain" };
  // Months differ in length by a day or two, so a few percent either way is not a real change.
  if (Math.abs(pct) < 5) return { text: `About the same (was ${num(before)})`, tone: "plain" };
  return { text: `${pct > 0 ? "Up" : "Down"} ${Math.abs(pct)}% (was ${num(before)})`, tone: pct > 0 ? "good" : "bad" };
}
const TONE: Record<string, string> = { good: "text-[#3a6729]", bad: "text-rose-700", plain: "text-slate-800" };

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
  const [W, H, L, R, T, B] = [720, 250, 44, 12, 14, 30];
  const count = Math.max(now.length, before.length, 2);
  const peak = Math.max(1, ...now.map((p) => p.value), ...before.map((p) => p.value));
  // A round top for the scale, so the side numbers are easy to read.
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 20000, 50000].find((s) => s * 4 >= peak) ?? Math.ceil(peak / 4);
  const top = step * 4;
  const x = (i: number) => L + (i * (W - L - R)) / (count - 1);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const path = (line: Point[]) => line.map((p, i) => `${x(i)},${y(p.value)}`).join(" ");
  const every = Math.ceil(now.length / 7);
  const dots = now.length <= 45;
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round((((e.clientX - box.left) / box.width) * W - L) / ((W - L - R) / (count - 1)));
    setAt(Math.min(count - 1, Math.max(0, i)));
  };
  const here = at === null ? null : { now: now[at], before: before[at], left: (x(at) / W) * 100 };
  const diff = here?.now && here.before ? here.now.value - here.before.value : 0;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-pan-y" role="img" aria-label={`${word}: the chosen dates against the dates compared with`}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(i * step)} y2={y(i * step)} stroke="#102A43" strokeOpacity={i ? 0.07 : 0.2} />
            <text x={L - 8} y={y(i * step) + 4} textAnchor="end" fontSize="11" fill="#64748b">{num(i * step)}</text>
          </g>
        ))}
        {now.map((p, i) => (i % every === 0 ? <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : "middle"} fontSize="11" fill="#64748b">{p.label}</text> : null))}
        {at !== null && <line x1={x(at)} x2={x(at)} y1={T} y2={H - B} stroke="#102A43" strokeOpacity="0.25" />}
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

/** Google's own numbers for the client's listing between any two dates, against the time just before, and what people searched. */
export default function PerformanceTab({ b }: { b: ReviewBusiness }) {
  const [range, setRange] = useState<Range>(() => { const p = presets()[2]; return { from: p.from, to: p.to }; });
  const [draft, setDraft] = useState<Range>(range);
  // What to compare with: the time just before, the same dates a year ago, or dates typed in below.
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

  const show = (r: Range) => { setDraft(r); setRange(r); };
  const connection = clientPath(b.id, hasReviewReplies(b) ? "replies" : "posts");
  const head = (
    <section className={`${CARD} px-5 py-4`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-base font-semibold tracking-tight text-[#102A43]">Performance on Google</h2>
          <p className="mt-1 text-[13px] text-slate-600">
            What people did with this client’s listing on Google Search and Google Maps. The numbers are Google’s own, read live. Google is about three days behind and keeps about 18 months.
          </p>
        </div>
        <button type="button" onClick={() => load(range, against)} disabled={loading} className={OUTLINE}><RefreshCw size={15} /> {loading ? "Reading Google…" : "Reload"}</button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Dates to show">
        {presets().map((p) => {
          const on = p.from === range.from && p.to === range.to;
          return (
            <button key={p.label} type="button" aria-pressed={on} onClick={() => show({ from: p.from, to: p.to })}
              className={`h-9 rounded-full px-3.5 text-[13px] font-semibold transition ${on ? "bg-[#102A43] text-white" : "bg-white text-[#102A43]/80 ring-1 ring-slate-200 hover:ring-slate-300"}`}>
              {p.label}
            </button>
          );
        })}
      </div>
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setRange(draft); }}>
        <div>
          <label className={LABEL} htmlFor="perf-from">From</label>
          <input id="perf-from" type="date" required min={earliestDay()} max={draft.to || addDays(todayIST(), -1)} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} className={FIELD} />
        </div>
        <div>
          <label className={LABEL} htmlFor="perf-to">To</label>
          <input id="perf-to" type="date" required min={draft.from || earliestDay()} max={addDays(todayIST(), -1)} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} className={FIELD} />
        </div>
        <button type="submit" disabled={loading} className={PRIMARY}>Show these dates</button>
      </form>
      <div className="mt-4 border-t border-[#102A43]/[0.06] pt-4">
        <div className={LABEL}>Compare with</div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Dates to compare with">
          {([["before", "The time just before"], ["year", "The same dates a year ago"], ["custom", "Dates I choose"]] as const).map(([id, label]) => {
            const on = comparing === id;
            const off = id === "year" && !yearAgoKept;
            return (
              <button key={id} type="button" aria-pressed={on} disabled={off} title={off ? "Google does not keep numbers that far back" : undefined}
                onClick={() => { setCompareWith(id); if (id === "custom" && !otherDraft.from) setOtherDraft(yearAgoKept ? yearAgo : { from: "", to: "" }); }}
                className={`h-9 rounded-full px-3.5 text-[13px] font-semibold transition disabled:opacity-40 ${on ? "bg-amber-500 text-white" : "bg-white text-[#102A43]/80 ring-1 ring-slate-200 hover:ring-slate-300"}`}>
                {label}
              </button>
            );
          })}
        </div>
        {comparing === "custom" && (
          <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setOther(otherDraft); }}>
            <div>
              <label className={LABEL} htmlFor="perf-cfrom">Compare from</label>
              <input id="perf-cfrom" type="date" required min={earliestDay()} max={otherDraft.to || addDays(todayIST(), -1)} value={otherDraft.from} onChange={(e) => setOtherDraft({ ...otherDraft, from: e.target.value })} className={FIELD} />
            </div>
            <div>
              <label className={LABEL} htmlFor="perf-cto">Compare to</label>
              <input id="perf-cto" type="date" required min={otherDraft.from || earliestDay()} max={addDays(todayIST(), -1)} value={otherDraft.to} onChange={(e) => setOtherDraft({ ...otherDraft, to: e.target.value })} className={FIELD} />
            </div>
            <button type="submit" disabled={loading} className={PRIMARY}>Compare with these dates</button>
            {!other.from && <p className="basis-full text-xs text-slate-500">Pick the two dates and press the button. Until then the time just before is used.</p>}
          </form>
        )}
      </div>
    </section>
  );

  if (loading && !report) return <>{head}<section className={`${CARD} px-6 py-10 text-center text-sm text-slate-500`}>Reading the numbers from Google…</section></>;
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
  const nothing = sum(days, viewsOf) === 0 && sum(days, leadsOf) === 0;
  const views = sum(days, viewsOf);
  const mobile = sum(days, (d) => d.mobile);
  const thisName = rangeName(report.from, report.to);
  const otherName = rangeName(report.beforeFrom, report.beforeTo);
  const dayCount = (n: number) => `${num(n)} day${n === 1 ? "" : "s"}`;
  const wordsWhen = report.wordsFrom === report.wordsTo ? monthName(report.wordsFrom, true) : `${monthName(report.wordsFrom, true)} to ${monthName(report.wordsTo, true)}`;

  return (
    <>
      {head}
      <Problem message={error} />
      {loading && <p role="status" className="px-1 text-[13px] font-semibold text-accent">Reading the new dates from Google…</p>}
      <div className={`space-y-4 transition-opacity ${loading ? "pointer-events-none opacity-40" : ""}`} aria-busy={loading}>
      <h3 className="px-1 text-[13px] font-semibold text-[#102A43]">
        <i className="mr-1.5 inline-block size-2.5 rounded-full bg-accent" />{thisName} <span className="font-normal text-slate-500">({dayCount(days.length)})</span>
        {compared ? <span className="font-normal text-slate-600"> compared with <i className="mx-1 inline-block size-2.5 rounded-full bg-amber-500" /><b className="font-semibold text-[#102A43]">{otherName}</b> <span className="text-slate-500">({dayCount(before.length)})</span></span>
          : <span className="font-normal text-slate-600">. Nothing to compare with: the time just before is further back than Google keeps. Choose other dates to compare with above.</span>}
      </h3>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {METRICS.map((t) => {
          const now = sum(days, t.value);
          const c = compared ? change(now, sum(before, t.value)) : { text: "", tone: "plain" as Tone };
          const colour = TONE[c.tone] ?? TONE.plain;
          const on = t.id === chosen.id;
          // A button: pressing a number puts it on the chart below. The line under the number wraps, as it is too long for one line on a phone.
          return (
            <button key={t.id} type="button" aria-pressed={on} onClick={() => setMetric(t.id)}
              className={`${CARD} flex min-w-0 flex-col p-4 text-left transition ${on ? "ring-2 ring-accent" : "hover:ring-1 hover:ring-slate-300"}`}>
              <div className="flex w-full items-start justify-between gap-2">
                <div className="text-xs font-semibold text-slate-500">{t.label}</div>
                <t.icon size={18} strokeWidth={1.8} className="shrink-0 text-slate-400" />
              </div>
              <div className={`mt-2 text-[28px] font-semibold leading-none tracking-tight ${colour}`}>{num(now)}</div>
              {c.text && <div className="mt-1.5 text-xs text-slate-500">{c.text}</div>}
            </button>
          );
        })}
      </div>
      <p className="px-1 text-xs text-slate-500">Press a number to see it on the chart. “Was” is the number in the dates compared with. What each number means is at the bottom of this page.</p>

      <Panel title={`${chosen.label}, ${by === "day" ? "day by day" : by === "week" ? "week by week" : "month by month"}`}>
        {nothing ? (
          <Empty icon={Eye} title="Google has no numbers for these dates" sub="A new or unverified listing shows nothing here until Google starts counting. The last three days are also still empty." />
        ) : (
          <div className="px-5 py-5">
            <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-slate-700">
              <span><i className="mr-1.5 inline-block h-1 w-5 rounded bg-accent align-middle" />{thisName}: <b>{num(sum(days, chosen.value))}</b></span>
              {compared && <span><i className="mr-1.5 inline-block w-5 border-t-[3px] border-dashed border-amber-500 align-middle" />{otherName}: <b>{num(sum(before, chosen.value))}</b></span>}
            </div>
            {/* On a phone the chart keeps a readable size and slides sideways. */}
            <div className="overflow-x-auto"><div className="min-w-[560px]"><Lines now={points(days, by, chosen.value)} before={points(before, by, chosen.value)} word={chosen.label} /></div></div>
            <p className="mt-2 text-xs text-slate-500">
              Move over the chart, or tap it, to see the numbers for that point. Both lines start from their first day, so the same point on each is the same day into the dates.{by === "week" ? " Each point is 7 days; the last one can be shorter." : ""}
            </p>
          </div>
        )}
      </Panel>

      {compared && (
        <Panel title="Side by side">
          <div className="overflow-x-auto">
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Number</th>
                  <th className={TH}><i className="mr-1.5 inline-block size-2.5 rounded-full bg-accent" />{thisName}</th>
                  <th className={TH}><i className="mr-1.5 inline-block size-2.5 rounded-full bg-amber-500" />{otherName}</th>
                  <th className={TH}>Difference</th>
                </tr>
              </thead>
              <tbody>
                {METRICS.map((m) => {
                  const [now, was] = [sum(days, m.value), sum(before, m.value)];
                  const gap = now - was;
                  const pct = was ? Math.round((gap / was) * 100) : null;
                  return (
                    <tr key={m.id} className={TR}>
                      <td className={`${TD} whitespace-nowrap font-semibold text-slate-900`}>{m.label}</td>
                      <td className={`${TD} font-semibold text-slate-900`}>{num(now)}</td>
                      <td className={TD}>{num(was)}</td>
                      <td className={`${TD} whitespace-nowrap font-semibold ${gap > 0 ? TONE.good : gap < 0 ? TONE.bad : "text-slate-500"}`}>
                        {gap === 0 ? "No change" : `${num(Math.abs(gap))} ${gap > 0 ? "more" : "fewer"}${pct === null ? "" : ` (${gap > 0 ? "up" : "down"} ${Math.abs(pct)}%)`}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {days.length !== before.length && (
            <p className="border-t border-[#102A43]/[0.06] px-5 py-3 text-xs text-slate-500">
              The two sets of dates are not the same length ({dayCount(days.length)} against {dayCount(before.length)}), so the longer one has a head start.
            </p>
          )}
        </Panel>
      )}

      {!nothing && (
        <Panel title="Where the views came from">
          <div className="grid gap-6 px-5 py-5 md:grid-cols-2">
            <Split title="Google Search or Google Maps" a={{ name: "Google Search", value: sum(days, (d) => d.search) }} b={{ name: "Google Maps", value: sum(days, (d) => d.maps) }} />
            <Split title="Phone or computer" a={{ name: "Phone", value: mobile }} b={{ name: "Computer", value: views - mobile }} />
          </div>
          <p className="border-t border-[#102A43]/[0.06] px-5 py-3 text-[13px] text-slate-600">
            Our own work between these dates: <b>{num(report.replies)}</b> {report.replies === 1 ? "reply" : "replies"} to reviews and <b>{num(report.posts)}</b> Google {report.posts === 1 ? "post" : "posts"}.
          </p>
        </Panel>
      )}

      <Panel title={`What people searched on Google, ${wordsWhen}`} count={report.words.length || undefined}>
        {report.wordsProblem ? <div className="px-5 pb-5"><Problem message={report.wordsProblem} /></div> : report.words.length === 0 ? (
          <Empty icon={Search} title="No searched words yet" sub="Google lists the words once enough people have found the listing by searching." />
        ) : (
          <>
            <p className="px-5 pt-4 text-xs text-slate-500">Google gives these by whole month only, so they cover every month your dates touch.</p>
            <div className="overflow-x-auto">
              <table className={TABLE}>
                <thead><tr><th className={TH}>Words typed on Google</th><th className={TH}>People who then saw this listing</th></tr></thead>
                <tbody>
                  {report.words.map((w) => (
                    <tr key={w.keyword} className={TR}>
                      <td className={`${TD} font-medium text-slate-900`}>{w.keyword}</td>
                      <td className={TD}>{w.under ? `Fewer than ${num(w.count)}` : num(w.count)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      <Panel title="What each number means">
        <dl className="grid gap-x-8 gap-y-4 px-5 py-5 md:grid-cols-2">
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
        <p className="border-t border-[#102A43]/[0.06] px-5 py-3 text-[13px] text-slate-600">
          Everything here is counted by Google on the client’s Google listing (the box with the shop’s name, photos and buttons). Nothing is counted on the client’s own website.
        </p>
      </Panel>
      </div>
    </>
  );
}
