"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, RefreshCw } from "lucide-react";
import { PLAIN } from "@/lib/reviews/look";

const OUTLINE = `${PLAIN} ring-1 ring-slate-200`;
import type { ReviewBusiness } from "@/lib/reviews/types";
import type { PostedReply } from "@/lib/reviews/auto-replies";
import { Problem } from "../ui";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Every reply the auto-replies posted for this client, from our own records. Opening it never calls Google. */
export default function PostedReplies({ business, canCheck }: { business: ReviewBusiness; canCheck: boolean }) {
  const router = useRouter();
  const [replies, setReplies] = useState<PostedReply[] | null>(null);
  const [error, setError] = useState("");
  const [stars, setStars] = useState(0);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState("");
  // Older reviews (written before auto-replies were turned on): null until counted.
  const [older, setOlder] = useState<{ unreplied: number; total: number } | null>(null);
  const [replying, setReplying] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/admin/businesses/${business.id}/replies/reviews`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not load the replies.");
        setReplies(body.replies as PostedReply[]);
      })
      .catch((e: Error) => setError(e.message));
  }, [business.id]);

  useEffect(load, [load]);

  async function post(body: Record<string, unknown>) {
    const response = await fetch(`/api/admin/businesses/${business.id}/replies`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Google could not be reached. Try again.");
    return data;
  }

  async function countOlder() {
    setReplying(true);
    setError("");
    setNote("");
    try {
      setOlder((await post({ older: "count" })).count as { unreplied: number; total: number });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not count the reviews.");
    } finally {
      setReplying(false);
    }
  }

  /** Replies to a few older reviews at a time, written the way the Settings say. */
  async function replyOlder() {
    if (!older) return;
    if (!confirm(`Post public replies on Google to the older reviews with no reply (a few at a time), written the way Settings say? They can only be removed on Google.`)) return;
    setReplying(true);
    setError("");
    setNote("");
    try {
      const result = (await post({ older: true })).result as { posted: number; error?: string; skipped?: boolean; remaining?: number };
      if (result.skipped) { setNote("A check is already running or the settings changed. Try again in a minute."); return; }
      const left = result.error ? Math.max(older.unreplied - result.posted, 0) : result.remaining ?? 0;
      setOlder({ ...older, unreplied: left });
      if (result.error) setError(result.error);
      else setNote(`${result.posted} ${result.posted === 1 ? "reply" : "replies"} posted.${left ? ` ${left} still to go: press the button again.` : " Every review now has a reply."}`);
      if (result.posted) { load(); router.refresh(); }
    } catch (e) {
      setError(e instanceof Error ? e.message : "The replies could not be posted.");
    } finally {
      setReplying(false);
    }
  }

  /** Runs the daily check now for this client: new reviews get their reply straight away. */
  async function checkNow() {
    setChecking(true);
    setError("");
    setNote("");
    try {
      const response = await fetch(`/api/admin/businesses/${business.id}/replies`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "The check could not run.");
      const result = body.result as { posted: number; error?: string; skipped?: boolean };
      if (result.error) throw new Error(result.error);
      setNote(result.skipped ? "A check is already running or the settings changed. Try again in a minute." : result.posted ? `Check complete. ${result.posted} ${result.posted === 1 ? "reply" : "replies"} posted.` : "Check complete. Google has no new review without a reply yet. A review written in the last few hours can take a while to reach Google’s system; the next daily check picks it up.");
      if (result.posted) {
        load();
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "The check could not run.");
    } finally {
      setChecking(false);
    }
  }

  const list = replies ?? [];
  const shown = stars ? list.filter((r) => r.stars === stars) : list;
  const chips = [0, 5, 4, 3, 2, 1].map((n) => ({ n, label: n ? `${n}★ (${list.filter((r) => r.stars === n).length})` : `All (${list.length})` }));

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-slate-600">
          {replies ? `${list.length} ${list.length === 1 ? "reply" : "replies"} posted by auto-replies, newest first.` : error ? "" : "Loading…"}
        </p>
        <a href="https://business.google.com/reviews" target="_blank" rel="noreferrer" className={`${PLAIN} h-9`}><ExternalLink size={15} /> All reviews on Google</a>
        <button type="button" className={`${OUTLINE} h-9`} disabled={!canCheck || checking} onClick={checkNow}
          title={canCheck ? undefined : "Auto-replies must be on and paid up."}>
          <RefreshCw size={15} className={checking ? "animate-spin" : undefined} /> {checking ? "Checking…" : "Check for new reviews now"}
        </button>
      </div>
      {note && <p className="mt-2 text-sm text-emerald-700">{note}</p>}
      {canCheck && (
        <div className="mt-3 rounded-2xl bg-slate-50 p-4 text-sm text-slate-700 ring-1 ring-slate-200">
          <p className="font-semibold text-slate-900">Older reviews</p>
          <p className="mt-1 text-xs text-slate-500">The daily check leaves the reviews from before auto-replies were turned on. Count them first, then reply to them here, a few at a time.</p>
          {older === null ? (
            <button type="button" className={`${OUTLINE} mt-2`} disabled={replying} onClick={countOlder}>{replying ? "Counting…" : "Count reviews with no reply"}</button>
          ) : older.unreplied === 0 ? (
            <p className="mt-2 font-medium text-emerald-800">{older.total ? `All ${older.total} reviews on Google have a reply.` : "Google shows no reviews on this listing yet."}</p>
          ) : (
            <>
              <p className="mt-2"><b>{older.unreplied}</b> of {older.total} reviews on Google have no reply yet.</p>
              <button type="button" className={`${OUTLINE} mt-2`} disabled={replying} onClick={replyOlder}>{replying ? "Replying…" : "Reply to older reviews"}</button>
            </>
          )}
        </div>
      )}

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
              <span className="font-semibold text-amber-500" aria-label={`${r.stars} ${r.stars === 1 ? "star" : "stars"}`}>{"★".repeat(r.stars)}<span className="text-slate-200" aria-hidden>{"★".repeat(5 - r.stars)}</span></span>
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
    </div>
  );
}
