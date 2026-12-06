"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Eye, Globe, MapPin, MessageCircle, Phone, RefreshCw, Search, Users } from "lucide-react";
import { CARD } from "@/lib/reviews/look";
import { leadsOf, monthName, type MonthNumbers, type PerformanceReport } from "@/lib/reviews/performance-types";
import { hasReviewReplies, type ReviewBusiness } from "@/lib/reviews/types";
import { Empty, Panel, Problem, TABLE, TD, TH, TR, type Tone } from "../ui";
import { OUTLINE, clientPath } from "./parts";

const num = (n: number) => n.toLocaleString("en-IN");

/** "Up 12% from Oct 26 (310)", in words, with the colour that goes with it. */
function change(now: number, before: number, beforeName: string): { text: string; tone: Tone } {
  if (!before) return { text: now ? `None in ${beforeName}` : `None in ${beforeName} either`, tone: "plain" };
  const pct = Math.round(((now - before) / before) * 100);
  // Months differ in length by a day or two, so a few percent either way is not a real change.
  if (now === before) return { text: `Same as ${beforeName}`, tone: "plain" };
  if (Math.abs(pct) < 5) return { text: `About the same as ${beforeName} (${num(before)})`, tone: "plain" };
  return { text: `${pct > 0 ? "Up" : "Down"} ${Math.abs(pct)}% from ${beforeName} (${num(before)})`, tone: pct > 0 ? "good" : "bad" };
}

/** Six bars, one a month, with the number on top. Plain boxes: no chart library. */
function Bars({ title, months, value }: { title: string; months: MonthNumbers[]; value: (m: MonthNumbers) => number }) {
  const top = Math.max(1, ...months.map(value));
  return (
    <figure className="min-w-0">
      <figcaption className="text-[13px] font-semibold text-[#102A43]">{title}</figcaption>
      <ol className="mt-3 flex h-40 items-end gap-2" aria-label={`${title}, month by month`}>
        {months.map((m, i) => {
          const v = value(m);
          return (
            <li key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[11px] font-semibold text-slate-700">{num(v)}</span>
              <span className={`w-full max-w-10 rounded-t-md ${i === months.length - 1 ? "bg-accent" : "bg-sky-200"}`} style={{ height: `${Math.max(2, (v / top) * 100)}%` }} />
              <span className="whitespace-nowrap text-[11px] text-slate-500">{monthName(m.month)}</span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

/** Google's own numbers for the client's listing: last month against the month before, six months, and what people searched. */
export default function PerformanceTab({ b }: { b: ReviewBusiness }) {
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/businesses/${b.id}/performance`, { cache: "no-store" });
      const data = (await res.json().catch(() => null)) as { report?: PerformanceReport; error?: string } | null;
      if (!res.ok || !data?.report) throw new Error(data?.error || "Google's numbers could not be read. Try again.");
      setReport(data.report);
    } catch (e) {
      setReport(null);
      setError(e instanceof Error ? e.message : "Google's numbers could not be read. Try again.");
    } finally {
      setLoading(false);
    }
  }, [b.id]);
  useEffect(() => { void load(); }, [load]);

  const connection = clientPath(b.id, hasReviewReplies(b) ? "replies" : "posts");
  const head = (
    <section className={`${CARD} flex flex-wrap items-center gap-3 px-5 py-4`}>
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="text-base font-semibold tracking-tight text-[#102A43]">Performance on Google</h2>
        <p className="mt-1 text-[13px] text-slate-600">
          Google’s own numbers for this client’s listing on Search and Maps, read live from Google. Full months only; Google is a few days behind.
        </p>
      </div>
      <button type="button" onClick={load} disabled={loading} className={OUTLINE}><RefreshCw size={15} /> {loading ? "Reading Google…" : "Reload"}</button>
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

  const months = report.months;
  const last = months[months.length - 1];
  const before = months[months.length - 2];
  const beforeName = monthName(before.month);
  const tiles: { label: string; icon: typeof Eye; value: (m: MonthNumbers) => number }[] = [
    { label: "Views", icon: Eye, value: (m) => m.views },
    { label: "Leads", icon: Users, value: leadsOf },
    { label: "Calls", icon: Phone, value: (m) => m.calls },
    { label: "Direction requests", icon: MapPin, value: (m) => m.directions },
    { label: "Website clicks", icon: Globe, value: (m) => m.website },
    { label: "Messages and bookings", icon: MessageCircle, value: (m) => m.messages + m.bookings },
  ];
  const nothing = months.every((m) => m.views === 0 && leadsOf(m) === 0);

  return (
    <>
      {head}
      <Problem message={error} />
      <h3 className="px-1 text-[13px] font-semibold text-[#102A43]">{monthName(last.month, true)}, compared with {monthName(before.month, true)}</h3>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {tiles.map((t) => {
          const c = change(t.value(last), t.value(before), beforeName);
          const colour = c.tone === "good" ? "text-[#3a6729]" : c.tone === "bad" ? "text-rose-700" : "text-slate-800";
          // Like the admin's other tiles, but the line under the number wraps: on a phone it is too long for one line.
          return (
            <div key={t.label} className={`${CARD} flex min-w-0 flex-col p-4`}>
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-semibold text-slate-500">{t.label}</div>
                <t.icon size={18} strokeWidth={1.8} className="shrink-0 text-slate-400" />
              </div>
              <div className={`mt-2 text-[28px] font-semibold leading-none tracking-tight ${colour}`}>{num(t.value(last))}</div>
              <div className="mt-1.5 text-xs text-slate-500">{c.text}</div>
            </div>
          );
        })}
      </div>
      <p className="px-1 text-xs text-slate-500">Views: times the listing was shown on Google Search and Maps. Leads: calls, direction requests, website clicks, messages and bookings added together.</p>

      <Panel title="Last 6 months">
        {nothing ? (
          <Empty icon={Eye} title="Google has no numbers for this listing yet" sub="A new or unverified listing shows nothing here until Google starts counting." />
        ) : (
          <>
            <div className="grid gap-6 px-5 py-5 md:grid-cols-2">
              <Bars title="Views" months={months} value={(m) => m.views} />
              <Bars title="Leads" months={months} value={leadsOf} />
            </div>
            <div className="overflow-x-auto border-t border-[#102A43]/[0.06]">
              <table className={TABLE}>
                <thead>
                  <tr>
                    <th className={TH}>Month</th><th className={TH}>Views</th><th className={TH}>Leads</th><th className={TH}>Calls</th><th className={TH}>Directions</th>
                    <th className={TH}>Website</th><th className={TH}>Messages</th><th className={TH}>Our replies</th><th className={TH}>Our posts</th>
                  </tr>
                </thead>
                <tbody>
                  {[...months].reverse().map((m) => (
                    <tr key={m.month} className={TR}>
                      <td className={`${TD} whitespace-nowrap font-semibold text-slate-900`}>{monthName(m.month, true)}</td>
                      <td className={TD}>{num(m.views)}</td><td className={TD}>{num(leadsOf(m))}</td><td className={TD}>{num(m.calls)}</td><td className={TD}>{num(m.directions)}</td>
                      <td className={TD}>{num(m.website)}</td><td className={TD}>{num(m.messages + m.bookings)}</td><td className={TD}>{num(m.replies)}</td><td className={TD}>{num(m.posts)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      <Panel title={`What people searched on Google, ${monthName(report.wordsMonth, true)}`} count={report.words.length || undefined}>
        {report.wordsProblem ? <div className="px-5 pb-5"><Problem message={report.wordsProblem} /></div> : report.words.length === 0 ? (
          <Empty icon={Search} title="No searched words yet" sub="Google lists the words once enough people have found the listing by searching." />
        ) : (
          <div className="overflow-x-auto">
            <table className={TABLE}>
              <thead><tr><th className={TH}>Words typed on Google</th><th className={TH}>Times this listing was shown</th></tr></thead>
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
        )}
      </Panel>
    </>
  );
}
