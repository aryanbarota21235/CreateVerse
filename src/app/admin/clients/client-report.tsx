"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, FileDown, MessageCircle } from "lucide-react";
import { PRIMARY } from "@/lib/reviews/look";
import {
  dayName, leadsOf, searchesToWorkOn, wordsMissingFromSite, monthName, rangeName, scoreOf, sum, viewsOf,
  type DayNumbers, type PerformanceExtras, type PerformanceReport, type SearchReport,
} from "@/lib/reviews/performance-types";
import { todayIST, type ReviewBusiness } from "@/lib/reviews/types";
import { OUTLINE, clientPath } from "./parts";

const num = (n: number) => n.toLocaleString("en-IN");
const pct = (now: number, was: number) => (was ? Math.round(((now - was) / was) * 100) : null);
const pagePath = (url: string) => {
  const path = url.replace(/^https?:\/\/[^/]+/, "") || "/";
  return path.includes("rwg_token=") ? `${path.split("?")[0]} (from the Google listing)` : path.split("?")[0] || "/";
};
const deviceWord: Record<string, string> = { MOBILE: "Phone", DESKTOP: "Computer", TABLET: "Tablet" };

/** "+12%" in green, "−8%" in red, or nothing to compare with. */
function Change({ now, was, compared }: { now: number; was: number; compared: boolean }) {
  if (!compared) return null;
  const p = pct(now, was);
  if (p === null) return <span className="text-xs text-slate-500">{now ? "new" : "–"}</span>;
  if (p === 0) return <span className="text-xs font-semibold text-slate-500">same</span>;
  return <span className={`text-xs font-semibold ${p > 0 ? "text-emerald-700" : "text-rose-700"}`}>{p > 0 ? "▲" : "▼"} {Math.abs(p)}%</span>;
}

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="report-section mt-7">
      <h2 className="border-b-2 border-[#102A43] pb-1.5 text-[15px] font-bold text-[#102A43]">{title}</h2>
      {sub && <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500">{sub}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

const T = "w-full border-collapse text-[12.5px]";
const TH = "border-b border-slate-300 py-1.5 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500";
const TD = "border-b border-slate-100 py-1.5 pr-3 align-top text-slate-700";

export default function ClientReport({ b, from, to, cfrom, cto }: { b: ReviewBusiness; from: string; to: string; cfrom: string; cto: string }) {
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [extras, setExtras] = useState<PerformanceExtras | null>(null);
  const [search, setSearch] = useState<SearchReport | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [byHand, setByHand] = useState(false);
  const api = `/api/admin/businesses/${b.id}`;
  const compare = cfrom ? `&cfrom=${cfrom}&cto=${cto}` : "";

  useEffect(() => {
    let live = true;
    const get = async <T,>(url: string, key: string): Promise<T | null> => {
      const res = await fetch(url, { cache: "no-store" }).catch(() => null);
      const data = res ? ((await res.json().catch(() => null)) as Record<string, unknown> | null) : null;
      return (data?.[key] as T | undefined) ?? null;
    };
    void (async () => {
      const main = await get<PerformanceReport>(`${api}/performance?from=${from}&to=${to}${compare}`, "report");
      if (!live) return;
      if (!main) { setError("Google's numbers could not be read. Go back and try again."); return; }
      setReport(main);
      const [more, site] = await Promise.all([
        get<PerformanceExtras>(`${api}/performance/extras?from=${from}&to=${to}`, "extras"),
        get<SearchReport>(`${api}/search-console?from=${from}&to=${to}${main.before.length ? `&cfrom=${main.beforeFrom}&cto=${main.beforeTo}` : ""}`, "search"),
      ]);
      if (!live) return;
      setExtras(more);
      setSearch(site);
    })();
    return () => { live = false; };
  }, [api, from, to, compare]);

  const back = `${clientPath(b.id)}/performance`;
  const bar = (ready: boolean) => (
    <div className="report-tools mb-4 flex flex-wrap items-center gap-2">
      <Link href={back} className={`${OUTLINE} inline-flex items-center gap-1.5`}><ArrowLeft size={15} /> Back to Performance</Link>
      <div className="ml-auto flex flex-wrap gap-2">
        {ready && <button type="button" onClick={copy} className={`${OUTLINE} inline-flex items-center gap-1.5`}><Copy size={15} /> {copied || "Copy a short summary"}</button>}
        {ready && b.phone && (
          <a href={`https://wa.me/${b.phone.replace(/\D/g, "").replace(/^(?=\d{10}$)/, "91")}?text=${encodeURIComponent(summary())}`} target="_blank" rel="noreferrer" className={`${OUTLINE} inline-flex items-center gap-1.5`}>
            <MessageCircle size={15} /> WhatsApp the summary
          </a>
        )}
        <button type="button" disabled={!ready} onClick={() => window.print()} className={`${PRIMARY} inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-[13px] disabled:opacity-50`}>
          <FileDown size={15} /> Save as PDF
        </button>
      </div>
      {ready && byHand && (
        <textarea readOnly aria-label="Short summary" value={summary()} rows={9} onFocus={(e) => e.currentTarget.select()} autoFocus
          className="basis-full rounded-lg border border-slate-200 bg-white p-3 text-[13px] text-slate-800" />
      )}
      {ready && <p className="basis-full text-xs text-slate-500">Save as PDF opens the print window: choose “Save as PDF” as the printer, then send the file to the client. The summary is a few lines for WhatsApp with the main numbers.</p>}
    </div>
  );

  if (error) return <div className="mx-auto max-w-[820px]">{bar(false)}<p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p></div>;
  if (!report) return <div className="mx-auto max-w-[820px]">{bar(false)}<p className="rounded-xl bg-white px-6 py-14 text-center text-sm text-slate-500 shadow-sm">Making the report from Google’s numbers…</p></div>;

  const { days, before } = report;
  const compared = before.length > 0;
  const thisName = rangeName(report.from, report.to);
  const otherName = compared ? rangeName(report.beforeFrom, report.beforeTo) : "";
  const total = (d: DayNumbers[], f: (x: DayNumbers) => number) => sum(d, f);
  const views = total(days, viewsOf);
  const leads = total(days, leadsOf);
  const score = compared && (views || leads) ? scoreOf(days, before) : null;
  const rows = [
    { label: "Views on Google", means: "People who saw the business on Google Search or Maps", f: viewsOf },
    { label: "Leads", means: "People who tapped Call, Directions, Website, Message or Book", f: leadsOf },
    { label: "Call taps", means: "Tapped Call on the listing", f: (d: DayNumbers) => d.calls },
    { label: "Direction taps", means: "Asked Google Maps for the way to the business", f: (d: DayNumbers) => d.directions },
    { label: "Website taps", means: "Opened the website from the listing", f: (d: DayNumbers) => d.website },
    { label: "Message and booking taps", means: "Sent a message or booked from the listing", f: (d: DayNumbers) => d.messages + d.bookings },
  ];
  const searchViews = total(days, (d) => d.search);
  const phone = total(days, (d) => d.mobile);
  const site = search?.connected && search.now ? search : null;
  const words = report.words.slice(0, 20);

  function summary() {
    const lines = [
      `${b.name}: Google report, ${thisName}`,
      "",
      `• ${num(views)} people saw you on Google${compared ? ` (${pctText(views, total(before, viewsOf))})` : ""}`,
      `• ${num(leads)} people tapped Call, Directions, Website or Message${compared ? ` (${pctText(leads, total(before, leadsOf))})` : ""}`,
      `• ${num(total(days, (d) => d.calls))} call taps and ${num(total(days, (d) => d.directions))} direction requests`,
    ];
    if (site?.now) lines.push(`• ${num(site.now.clicks)} people opened your website from Google search`);
    if (extras?.reviews) lines.push(`• Rating ${extras.reviews.average.toFixed(1)}★ from ${num(extras.reviews.total)} reviews`);
    if (report?.replies || report?.posts) lines.push(`• We replied to ${num(report?.replies ?? 0)} reviews and published ${num(report?.posts ?? 0)} Google posts for you`);
    if (score) lines.push(`• Score: ${score.total} out of 100 (${score.band.word})`);
    lines.push("", "Full report attached. – CreateVerse");
    return lines.join("\n");
  }
  function pctText(now: number, was: number) {
    const p = pct(now, was);
    return p === null ? "new" : p === 0 ? `same as ${otherName}` : `${p > 0 ? "up" : "down"} ${Math.abs(p)}% on ${otherName}`;
  }
  async function copy() {
    try { await navigator.clipboard.writeText(summary()); setCopied("Copied"); setByHand(false); } catch { setCopied("Copy it from the box"); setByHand(true); }
    setTimeout(() => setCopied(""), 2500);
  }

  return (
    <div className="mx-auto max-w-[820px]">
      <style>{`
        @media print {
          @page { size: A4; margin: 12mm; }
          body * { visibility: hidden !important; }
          #client-report, #client-report * { visibility: visible !important; }
          body :not(:has(#client-report)):not(#client-report):not(#client-report *) { display: none !important; }
          body :has(#client-report) { margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; background: #fff !important;
            max-width: none !important; width: auto !important; height: auto !important; min-height: 0 !important; overflow: visible !important; position: static !important; display: block !important; transform: none !important; }
          html, body { background: #fff !important; }
          #client-report { box-shadow: none !important; border: 0 !important; padding: 0 !important; max-width: none !important; }
          .report-section { break-inside: avoid; }
          * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
      {bar(true)}
      <article id="client-report" className="rounded-2xl bg-white px-4 py-8 text-slate-800 shadow-sm ring-1 ring-slate-200 sm:px-10">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">Google performance report</p>
            <h1 className="mt-1 text-[26px] font-bold leading-tight text-[#102A43]">{b.name}</h1>
            <p className="mt-1 text-[13px] text-slate-600">{thisName}{compared && <> · compared with {otherName}</>}</p>
          </div>
          <div className="text-right">
            <p className="text-[15px] font-bold tracking-tight text-[#102A43]">CreateVerse</p>
            <p className="text-[11px] text-slate-500">Prepared on {dayName(todayIST(), true)}</p>
          </div>
        </header>

        <section className="report-section mt-6 grid gap-3 sm:grid-cols-[1fr_auto]">
          <div className="rounded-xl bg-slate-50 px-5 py-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">In short</p>
            <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-slate-800">
              <li><b>{num(views)}</b> people saw {b.name} on Google{compared && <> — {pctText(views, total(before, viewsOf))}</>}.</li>
              <li><b>{num(leads)}</b> of them did something: tapped Call, Directions, Website or Message{compared && <> — {pctText(leads, total(before, leadsOf))}</>}.</li>
              {site?.now && <li><b>{num(site.now.clicks)}</b> people opened the website from Google search results.</li>}
              {extras?.reviews && <li>Rating <b>{extras.reviews.average.toFixed(1)}★</b> from <b>{num(extras.reviews.total)}</b> reviews{extras.reviews.fresh ? <>, with <b>{num(extras.reviews.fresh)}</b> new in these dates</> : null}.</li>}
              {(report.replies > 0 || report.posts > 0) && <li>We replied to <b>{num(report.replies)}</b> reviews and published <b>{num(report.posts)}</b> Google posts.</li>}
            </ul>
          </div>
          {score && (
            <div className="flex min-w-[150px] flex-col items-center justify-center rounded-xl px-5 py-4 text-white" style={{ background: score.band.colour }}>
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">Score</p>
              <p className="text-[38px] font-bold leading-none">{score.total}</p>
              <p className="text-[12px] opacity-90">out of 100 · {score.band.word}</p>
            </div>
          )}
        </section>

        <Section title="Google listing numbers" sub="The listing is the business box people see on Google Maps and Google Search. These are Google’s own numbers.">
          <table className={T}>
            <thead><tr><th className={TH}>What</th><th className={`${TH} text-right`}>{thisName}</th>{compared && <th className={`${TH} text-right`}>{otherName}</th>}{compared && <th className={`${TH} text-right`}>Change</th>}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <td className={TD}><b className="text-[#102A43]">{r.label}</b><br /><span className="text-[11.5px] text-slate-500">{r.means}</span></td>
                  <td className={`${TD} text-right text-[14px] font-bold text-[#102A43]`}>{num(total(days, r.f))}</td>
                  {compared && <td className={`${TD} text-right`}>{num(total(before, r.f))}</td>}
                  {compared && <td className={`${TD} text-right`}><Change now={total(days, r.f)} was={total(before, r.f)} compared /></td>}
                </tr>
              ))}
            </tbody>
          </table>
          {views > 0 && (
            <p className="mt-3 text-[12.5px] text-slate-600">
              Where they saw it: <b>{Math.round((searchViews / views) * 100)}%</b> on Google Search, <b>{100 - Math.round((searchViews / views) * 100)}%</b> on Google Maps.
              {" "}On what: <b>{Math.round((phone / views) * 100)}%</b> on a phone, <b>{100 - Math.round((phone / views) * 100)}%</b> on a computer.
            </p>
          )}
        </Section>

        {extras && extras.months.length > 0 && (
          <Section title="Month by month" sub="The last six full months of the listing, newest first.">
            <table className={T}>
              <thead><tr><th className={TH}>Month</th><th className={`${TH} text-right`}>Views</th><th className={`${TH} text-right`}>Leads</th><th className={`${TH} text-right`}>Call taps</th><th className={`${TH} hidden text-right sm:table-cell`}>Direction taps</th><th className={`${TH} hidden text-right sm:table-cell`}>Website taps</th></tr></thead>
              <tbody>
                {extras.months.map((m) => (
                  <tr key={m.month}>
                    <td className={`${TD} font-semibold text-[#102A43]`}>{monthName(`${m.month}-01`, true)}</td>
                    <td className={`${TD} text-right`}>{num(m.views)}</td>
                    <td className={`${TD} text-right font-semibold`}>{num(m.leads)}</td>
                    <td className={`${TD} text-right`}>{num(m.calls)}</td>
                    <td className={`${TD} hidden text-right sm:table-cell`}>{num(m.directions)}</td>
                    <td className={`${TD} hidden text-right sm:table-cell`}>{num(m.website)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        )}

        {words.length > 0 && (
          <Section title="What people typed on Google to find the business"
            sub={`${report.wordsFrom === report.wordsTo ? monthName(report.wordsFrom, true) : `${monthName(report.wordsFrom, true)} to ${monthName(report.wordsTo, true)}`}. The number is how many people saw the listing after searching those words. Google does not give exact numbers below 15.`}>
            <ol className="grid grid-cols-2 gap-x-8 text-[12.5px]">
              {words.map((w, i) => (
                <li key={w.keyword} className="flex items-baseline gap-2 border-b border-slate-100 py-1.5">
                  <span className="w-5 shrink-0 text-right text-[11px] text-slate-400">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-slate-800">{w.keyword}</span>
                  <span className="shrink-0 font-semibold text-[#102A43]">{w.under ? `under ${w.count}` : num(w.count)}</span>
                </li>
              ))}
            </ol>
          </Section>
        )}

        {site?.now && (
          <Section title="The website in Google search results" sub="Separate from the listing: how the website itself did in normal Google search results.">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Clicks to the website", now: site.now.clicks, was: site.before?.clicks },
                { label: "Times it appeared in Google", now: site.now.shown, was: site.before?.shown },
              ].map((t) => (
                <div key={t.label} className="rounded-lg bg-slate-50 px-3 py-2.5">
                  <p className="text-[11px] text-slate-500">{t.label}</p>
                  <p className="text-[18px] font-bold text-[#102A43]">{num(t.now)}</p>
                  {t.was !== undefined && <Change now={t.now} was={t.was} compared />}
                </div>
              ))}
              <div className="rounded-lg bg-slate-50 px-3 py-2.5">
                <p className="text-[11px] text-slate-500">Clicks for every 100 appearances</p>
                <p className="text-[18px] font-bold text-[#102A43]">{site.now.shown ? ((site.now.clicks / site.now.shown) * 100).toFixed(1) : "0"}</p>
              </div>
              <div className="rounded-lg bg-slate-50 px-3 py-2.5">
                <p className="text-[11px] text-slate-500">Average position (1 is the top)</p>
                <p className="text-[18px] font-bold text-[#102A43]">{site.now.position.toFixed(1)}</p>
              </div>
            </div>
            {site.queries.length > 0 && (
              <table className={`${T} mt-4`}>
                <thead><tr><th className={TH}>Top searches that brought visitors</th><th className={`${TH} text-right`}>Appeared</th><th className={`${TH} text-right`}>Position</th><th className={`${TH} text-right`}>Clicks</th></tr></thead>
                <tbody>
                  {site.queries.slice(0, 15).map((r) => (
                    <tr key={r.name}><td className={TD}>{r.name}</td><td className={`${TD} text-right`}>{num(r.shown)}</td><td className={`${TD} text-right`}>{r.position.toFixed(1)}</td><td className={`${TD} text-right font-semibold text-[#102A43]`}>{num(r.clicks)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
            {site.pages.length > 0 && (
              <table className={`${T} mt-4`}>
                <thead><tr><th className={TH}>Pages people opened from Google</th><th className={`${TH} text-right`}>Clicks</th></tr></thead>
                <tbody>
                  {site.pages.slice(0, 10).map((r) => (
                    <tr key={r.name}><td className={TD}>{pagePath(r.name)}</td><td className={`${TD} text-right font-semibold text-[#102A43]`}>{num(r.clicks)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
            {site.devices.length > 0 && (
              <p className="mt-3 text-[12.5px] text-slate-600">
                Clicks by device: {site.devices.map((d) => `${deviceWord[d.name] ?? d.name} ${num(d.clicks)}`).join(" · ")}.
              </p>
            )}
          </Section>
        )}

        {site && (searchesToWorkOn(site.queries).length > 0 || wordsMissingFromSite(report.words, site.queries).length > 0) && (
          <Section title="What we will work on next" sub="Searches where the website is close to the top, and words people used to find the listing where the website is not on page one yet.">
            <div className="grid gap-6 sm:grid-cols-2">
              <table className={T}>
                <thead><tr><th className={TH}>Close to the top</th><th className={`${TH} text-right`}>Position now</th></tr></thead>
                <tbody>
                  {searchesToWorkOn(site.queries).slice(0, 10).map((q) => <tr key={q.name}><td className={TD}>{q.name}</td><td className={`${TD} text-right`}>{q.position.toFixed(1)}</td></tr>)}
                </tbody>
              </table>
              <table className={T}>
                <thead><tr><th className={TH}>Words to add to the website</th><th className={`${TH} text-right`}>Searches</th></tr></thead>
                <tbody>
                  {wordsMissingFromSite(report.words, site.queries).slice(0, 10).map((w) => <tr key={w.keyword}><td className={TD}>{w.keyword}</td><td className={`${TD} text-right`}>{w.under ? `under ${w.count}` : num(w.count)}</td></tr>)}
                </tbody>
              </table>
            </div>
          </Section>
        )}

        {extras?.reviews && (
          <Section title="Google reviews">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Average rating", `${extras.reviews.average.toFixed(1)}★`],
                ["All reviews", num(extras.reviews.total)],
                ["New in these dates", num(extras.reviews.fresh)],
                ["Replied to", `${num(extras.reviews.replied)} of the newest ${num(extras.reviews.read)}`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-slate-50 px-3 py-2.5">
                  <p className="text-[11px] text-slate-500">{label}</p>
                  <p className="text-[16px] font-bold text-[#102A43]">{value}</p>
                </div>
              ))}
            </div>
          </Section>
        )}

        {(report.replies > 0 || report.posts > 0) && (
          <Section title="Work done by CreateVerse in these dates">
            <ul className="list-disc space-y-1 pl-5 text-[13px]">
              {report.replies > 0 && <li>{num(report.replies)} replies posted to Google reviews</li>}
              {report.posts > 0 && <li>{num(report.posts)} posts published on the Google listing</li>}
            </ul>
          </Section>
        )}

        {score && (
          <Section title="How the score is worked out" sub="Our own score out of 100, not Google’s, so one number shows how the listing is doing.">
            <table className={T}>
              <tbody>
                {score.parts.map((p) => (
                  <tr key={p.label}><td className={TD}>{p.label}</td><td className={`${TD} text-slate-500`}>{p.note}</td><td className={`${TD} text-right font-semibold text-[#102A43]`}>{Math.round(p.got)} / {p.max}</td></tr>
                ))}
              </tbody>
            </table>
          </Section>
        )}

        <footer className="mt-8 border-t border-slate-200 pt-3 text-[11px] text-slate-400">
          Numbers from Google Business Profile{site ? " and Google Search Console" : ""}. Google’s numbers are about three days behind. Prepared by CreateVerse · createverse.in
        </footer>
      </article>
    </div>
  );
}
