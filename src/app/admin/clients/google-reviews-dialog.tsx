"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { PLAIN } from "@/lib/reviews/look";
import type { ReviewBusiness } from "@/lib/reviews/types";
import type { PostedReply } from "@/lib/reviews/auto-replies";
import { Dialog, Problem } from "../ui";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Every reply the auto-replies posted for this client, from our own records. Opening it never calls Google. */
export default function PostedRepliesDialog({ business, onClose }: { business: ReviewBusiness; onClose: () => void }) {
  const [replies, setReplies] = useState<PostedReply[] | null>(null);
  const [error, setError] = useState("");
  const [stars, setStars] = useState(0);

  useEffect(() => {
    fetch(`/api/admin/businesses/${business.id}/replies/reviews`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not load the replies.");
        setReplies(body.replies as PostedReply[]);
      })
      .catch((e: Error) => setError(e.message));
  }, [business.id]);

  const list = replies ?? [];
  const shown = stars ? list.filter((r) => r.stars === stars) : list;
  const chips = [0, 5, 4, 3, 2, 1].map((n) => ({ n, label: n ? `${n}★ (${list.filter((r) => r.stars === n).length})` : `All (${list.length})` }));

  return (
    <Dialog title={`Replies posted for ${business.name}`} onClose={onClose} wide>
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-slate-600">
          {replies ? `${list.length} ${list.length === 1 ? "reply" : "replies"} posted by auto-replies, newest first.` : error ? "" : "Loading…"}
        </p>
        <a href="https://business.google.com/reviews" target="_blank" rel="noreferrer" className={`${PLAIN} h-9`}><ExternalLink size={15} /> All reviews on Google</a>
      </div>

      {list.length > 0 && (
        <div role="radiogroup" aria-label="Star rating" className="mt-3 flex flex-wrap gap-1.5">
          {chips.map(({ n, label }) => (
            <button key={n} type="button" role="radio" aria-checked={stars === n} onClick={() => setStars(n)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${stars === n ? "bg-[#102A43] text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900"}`}>
              {label}
            </button>
          ))}
        </div>
      )}

      <Problem message={error} />
      {replies && list.length === 0 && <p className="mt-4 text-sm text-slate-600">No replies posted yet. Each reply the daily check posts shows up here.</p>}
      {list.length > 0 && shown.length === 0 && <p className="mt-4 text-sm text-slate-600">No replies to {stars}-star reviews yet.</p>}

      <ul className="mt-3 space-y-2.5">
        {shown.map((r) => (
          <li key={r.id} className="rounded-2xl bg-white p-4 ring-1 ring-[#102A43]/[0.08]">
            <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-semibold text-amber-500" aria-label={`${r.stars} stars`}>{"★".repeat(r.stars)}<span className="text-slate-200" aria-hidden>{"★".repeat(5 - r.stars)}</span></span>
              <span className="font-semibold text-[#102A43]">{r.reviewer || "Google user"}</span>
              <span className="text-xs text-slate-500">reviewed {day(r.reviewedAt)}</span>
            </div>
            <p className={`mt-1.5 whitespace-pre-line text-sm ${r.review ? "text-slate-700" : "italic text-slate-400"}`}>{r.review || "Rating only, no text."}</p>
            <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-3">
              <p className="mb-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="rounded-full bg-sky-100 px-2 py-px font-semibold text-sky-800">{r.writtenBy === "ai" ? "AI reply" : "Template reply"}</span>
                posted {day(r.createdAt)}
              </p>
              <p className="whitespace-pre-line text-sm text-slate-700">{r.reply}</p>
            </div>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
