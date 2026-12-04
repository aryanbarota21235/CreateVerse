"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { PLAIN } from "@/lib/reviews/look";
import type { ReviewBusiness } from "@/lib/reviews/types";
import type { ReviewWithReply } from "@/lib/reviews/auto-replies";
import { Dialog, Problem } from "../ui";

type Data = { total: number | null; average: number | null; reviews: ReviewWithReply[] };
type Filter = "all" | "ours" | "none";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Read-only list of the client's newest Google reviews and replies, straight from Google. */
export default function GoogleReviewsDialog({ business, onClose }: { business: ReviewBusiness; onClose: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/businesses/${business.id}/replies/reviews`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not read Google reviews.");
      setData(body as Data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read Google reviews.");
    } finally {
      setLoading(false);
    }
  }, [business.id]);

  useEffect(() => { load(); }, [load]);

  const reviews = data?.reviews ?? [];
  const ours = reviews.filter((r) => r.byUs).length;
  const none = reviews.filter((r) => !r.reply).length;
  const shown = reviews.filter((r) => filter === "all" || (filter === "ours" ? r.byUs : !r.reply));
  const chips: [Filter, string][] = [["all", `All (${reviews.length})`], ["ours", `Auto-replies (${ours})`], ["none", `No reply (${none})`]];

  return (
    <Dialog title={`Google reviews for ${business.name}`} onClose={onClose} wide>
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-slate-600">
          {data ? <>
            {data.average ? <><b className="text-[#102A43]">★ {data.average.toFixed(1)}</b> · </> : null}
            {data.total ? `${data.total} reviews on Google · ` : ""}newest {reviews.length} below
          </> : loading ? "Reading reviews from Google…" : ""}
        </p>
        <button type="button" onClick={load} disabled={loading} className={`${PLAIN} h-9 ring-1 ring-slate-200`}>
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
        <a href="https://business.google.com/reviews" target="_blank" rel="noreferrer" className={`${PLAIN} h-9`}><ExternalLink size={15} /> Open on Google</a>
      </div>

      {data && reviews.length > 0 && (
        <div role="radiogroup" aria-label="Show" className="mt-3 flex flex-wrap gap-1.5">
          {chips.map(([key, label]) => (
            <button key={key} type="button" role="radio" aria-checked={filter === key} onClick={() => setFilter(key)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${filter === key ? "bg-[#102A43] text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900"}`}>
              {label}
            </button>
          ))}
        </div>
      )}

      <Problem message={error} />
      {data && reviews.length === 0 && <p className="mt-4 text-sm text-slate-600">No reviews on this Google listing yet.</p>}
      {data && reviews.length > 0 && shown.length === 0 && <p className="mt-4 text-sm text-slate-600">None in this list.</p>}

      <ul className="mt-3 space-y-2.5">
        {shown.map((r) => (
          <li key={r.reviewId} className="rounded-2xl bg-white p-4 ring-1 ring-[#102A43]/[0.08]">
            <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-semibold text-amber-500" aria-label={`${r.stars} stars`}>{"★".repeat(r.stars)}<span className="text-slate-200">{"★".repeat(5 - r.stars)}</span></span>
              <span className="font-semibold text-[#102A43]">{r.reviewer || "Google user"}</span>
              <span className="text-xs text-slate-500">{day(r.createTime)}</span>
            </div>
            <p className={`mt-1.5 whitespace-pre-line text-sm ${r.comment ? "text-slate-700" : "italic text-slate-400"}`}>{r.comment || "Rating only, no text."}</p>
            {r.reply ? (
              <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-3">
                <p className="mb-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className={`rounded-full px-2 py-px font-semibold ${r.byUs ? "bg-sky-100 text-sky-800" : "bg-slate-200 text-slate-700"}`}>{r.byUs ? "Auto-reply" : "Reply"}</span>
                  {r.replyTime && day(r.replyTime)}
                </p>
                <p className="whitespace-pre-line text-sm text-slate-700">{r.reply}</p>
              </div>
            ) : (
              <p className="mt-2 text-xs font-medium text-amber-700">No reply yet</p>
            )}
          </li>
        ))}
      </ul>
      {data && <p className="mt-3 text-xs text-slate-500">Read live from Google; nothing here changes the listing. &ldquo;Auto-reply&rdquo; marks replies these auto-replies posted; &ldquo;Reply&rdquo; is one written another way, for example by the owner on Google.</p>}
    </Dialog>
  );
}
