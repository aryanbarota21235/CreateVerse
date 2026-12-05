"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, ImagePlus, Send, Sparkles, Trash2 } from "lucide-react";
import { FIELD, LABEL, PLAIN, PRIMARY } from "@/lib/reviews/look";
import { POST_TEXT_LENGTH, type GooglePost } from "@/lib/reviews/posts-types";
import { todayIST, type ReviewBusiness } from "@/lib/reviews/types";
import { Dialog, Problem, useAction } from "../ui";

type Data = { posts: GooglePost[]; ready: boolean; aiConfigured: boolean; paidUp: boolean };
const OUTLINE = `${PLAIN} ring-1 ring-slate-200`;
const day = (d: string) => new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Shrinks a chosen photo in the browser to a JPEG no wider or taller than `max`. */
async function toJpeg(file: File, max: number, quality: number) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { url: canvas.toDataURL("image/jpeg", quality), width: bitmap.width, height: bitmap.height };
}

const STATUS: Record<GooglePost["status"], { label: string; tone: string }> = {
  scheduled: { label: "Scheduled", tone: "bg-sky-100 text-sky-800" },
  posting: { label: "Posting…", tone: "bg-amber-100 text-amber-800" },
  posted: { label: "Posted", tone: "bg-emerald-100 text-emerald-800" },
  failed: { label: "Failed", tone: "bg-rose-100 text-rose-800" },
};

/** Photo posts for the client's Google listing: write or AI-draft, pick a date, and the daily run publishes it. */
export default function PostsDialog({ business, onClose }: { business: ReviewBusiness; onClose: () => void }) {
  const url = `/api/admin/businesses/${business.id}/posts`;
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState("");
  const [photo, setPhoto] = useState<{ full: string; thumb: string } | null>(null);
  const [photoNote, setPhotoNote] = useState("");
  const [text, setText] = useState("");
  const [byAi, setByAi] = useState(false);
  const [aiNote, setAiNote] = useState("");
  const [date, setDate] = useState(todayIST());
  const [note, setNote] = useState("");
  const [drafting, setDrafting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const { run, busy, error } = useAction();

  const load = useCallback(async () => {
    try {
      const response = await fetch(url, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not load the posts.");
      setData(body as Data);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load the posts.");
    }
  }, [url]);
  useEffect(() => { load(); }, [load]);

  async function choosePhoto(file?: File) {
    setPhotoNote("");
    if (!file) return;
    try {
      const full = await toJpeg(file, 1600, 0.85);
      if (full.width < 400 || full.height < 300) return setPhotoNote("That photo is too small for Google (it needs at least 400 x 300). Choose a bigger one.");
      const thumb = await toJpeg(file, 240, 0.7);
      setPhoto({ full: full.url, thumb: thumb.url });
    } catch {
      setPhotoNote("That file could not be opened as a photo. Choose a JPG or PNG.");
    }
  }

  async function draft() {
    setDrafting(true);
    setNote("");
    const result = await run(`${url}/caption`, "POST", { note: aiNote });
    setDrafting(false);
    if (typeof result?.text === "string") {
      setText(result.text);
      setByAi(true);
    }
  }

  async function schedule(event: React.FormEvent) {
    event.preventDefault();
    if (!photo || !text.trim()) return;
    setNote("");
    const result = await run(url, "POST", { text, date, photo: photo.full, thumb: photo.thumb, writtenBy: byAi ? "ai" : "admin" });
    if (!result) return;
    setPhoto(null);
    setText("");
    setByAi(false);
    setAiNote("");
    if (fileInput.current) fileInput.current.value = "";
    const when = date === todayIST() ? "It goes out at the next daily run (about 10 a.m.); press Post now to send it straight away." : `It goes out on ${day(date)} at about 10 a.m.`;
    setNote(`Saved. ${when}${data?.paidUp ? "" : " Record a payment first, or it will wait."}`);
    await load();
  }

  async function postNow(post: GooglePost) {
    if (!confirm(`Post this on ${business.name}'s Google listing now?`)) return;
    setNote("");
    const result = await run(`${url}/${post.id}`, "POST");
    if (result) {
      const posted = (result.post as GooglePost | null)?.status === "posted";
      setNote(posted ? "Posted on Google. It can take a few minutes to show on the listing." : "");
    }
    await load();
  }

  async function removePost(post: GooglePost) {
    if (!confirm("Delete this post? It has not gone out yet.")) return;
    setNote("");
    await run(`${url}/${post.id}`, "DELETE");
    await load();
  }

  if (!data) {
    return <Dialog title={`Google posts for ${business.name}`} onClose={onClose}>
      {loadError ? <Problem message={loadError} /> : <p className="text-sm text-slate-600">Loading posts…</p>}
    </Dialog>;
  }

  const waiting = data.posts.filter((p) => p.status !== "posted").sort((a, b) => a.date.localeCompare(b.date));
  const done = data.posts.filter((p) => p.status === "posted").sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""));

  return (
    <Dialog title={`Google posts for ${business.name}`} onClose={onClose} onSubmit={schedule} wide>
      <p className="text-sm text-slate-600">A post is a photo with a short text on the client’s Google listing. Save it with a date and it goes out by itself that day at about 10 a.m.</p>
      {!data.ready && <p className="mt-3 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900 ring-1 ring-amber-200">Connect the client’s Google account and choose the location first, in <b>Reply settings</b>. Posts use the same connection.</p>}
      {data.ready && !data.paidUp && <p className="mt-3 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900 ring-1 ring-amber-200">No payment covers today. Posts wait until a payment is recorded.</p>}

      <fieldset disabled={busy || !data.ready} className="mt-3 space-y-3 rounded-2xl bg-white p-4 ring-1 ring-[#102A43]/[0.08]">
        <h3 className="text-[15px] font-semibold text-[#102A43]">New post</h3>
        <div>
          <span className={LABEL}>Photo</span>
          <div className="flex flex-wrap items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo && <img src={photo.thumb} alt="Chosen photo" className="h-20 w-20 rounded-xl object-cover ring-1 ring-slate-200" />}
            <input ref={fileInput} id="post-photo" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => choosePhoto(e.target.files?.[0])} />
            <label htmlFor="post-photo" className={`${OUTLINE} cursor-pointer`}><ImagePlus size={15} /> {photo ? "Change photo" : "Choose photo"}</label>
          </div>
          {photoNote && <p className="mt-1 text-xs font-medium text-rose-700">{photoNote}</p>}
        </div>
        <div>
          <label htmlFor="post-text" className={LABEL}>Post text</label>
          <textarea id="post-text" rows={5} className={FIELD} maxLength={POST_TEXT_LENGTH} value={text} placeholder="Write it yourself, or let AI draft it below and then edit."
            onChange={(e) => { setText(e.target.value); if (!e.target.value) setByAi(false); }} />
          <p className="mt-1 text-xs text-slate-500">{text.length}/{POST_TEXT_LENGTH}. Don’t put a phone number in the text; Google rejects posts that have one.</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <label htmlFor="post-ai-note" className="mb-1 block text-xs font-semibold text-slate-600">Or let AI write it{data.aiConfigured ? "" : " (not set up yet)"}</label>
          <div className="flex flex-wrap gap-2">
            <input id="post-ai-note" className={`${FIELD} min-w-48 flex-1`} maxLength={300} disabled={!data.aiConfigured} value={aiNote} onChange={(e) => setAiNote(e.target.value)} placeholder="What is the post about? e.g. new Diwali sweets box" />
            <button type="button" className={OUTLINE} disabled={!data.aiConfigured || drafting} onClick={draft}><Sparkles size={15} /> {drafting ? "Writing…" : text ? "Write again with AI" : "Write with AI"}</button>
          </div>
          {!data.aiConfigured && <p className="mt-1 text-xs text-slate-500">Needs an AI key on the server (GEMINI_API_KEY in Vercel). Until then, write the text yourself.</p>}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="post-date" className={LABEL}>Post on</label>
            <input id="post-date" type="date" required className={FIELD} min={todayIST()} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <button className={PRIMARY} disabled={busy || !photo || !text.trim() || !date}>{busy && !drafting ? "Saving…" : "Schedule post"}</button>
        </div>
      </fieldset>

      {note && <p role="status" className="mt-3 text-sm font-medium text-emerald-800">{note}</p>}
      <Problem message={error || loadError || undefined} />

      <PostList title="Waiting to go out" empty="Nothing is scheduled." posts={waiting}>
        {(post) => (
          <>
            <button type="button" className={`${OUTLINE} h-9`} disabled={busy || !data.ready || post.status === "posting"} onClick={() => postNow(post)}><Send size={14} /> {post.status === "failed" ? "Try again now" : "Post now"}</button>
            <button type="button" aria-label="Delete post" className="flex size-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700" disabled={busy || post.status === "posting"} onClick={() => removePost(post)}><Trash2 size={16} /></button>
          </>
        )}
      </PostList>
      <PostList title="Posted on Google" empty="No posts have gone out yet." posts={done}>
        {(post) => post.googleUrl ? <a className={`${PLAIN} h-9`} href={post.googleUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} /> View on Google</a> : null}
      </PostList>
    </Dialog>
  );
}

function PostList({ title, empty, posts, children }: { title: string; empty: string; posts: GooglePost[]; children: (post: GooglePost) => React.ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className="text-sm font-semibold text-[#102A43]">{title} <span className="font-normal text-slate-500">({posts.length})</span></h3>
      {posts.length === 0 ? <p className="mt-1 text-sm text-slate-500">{empty}</p> : (
        <ul className="mt-2 space-y-2.5">
          {posts.map((post) => (
            <li key={post.id} className="flex gap-3 rounded-2xl bg-white p-3 ring-1 ring-[#102A43]/[0.08]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={post.thumb} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover ring-1 ring-slate-200" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className={`rounded-full px-2 py-px font-semibold ${STATUS[post.status].tone}`}>{STATUS[post.status].label}</span>
                  {post.status === "posted" && post.postedAt ? `on ${day(post.postedAt)}` : `for ${day(post.date)}`}
                  <span className="rounded-full bg-slate-100 px-2 py-px text-slate-600">{post.writtenBy === "ai" ? "AI text" : "Written by you"}</span>
                </p>
                <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-slate-700">{post.text}</p>
                {post.error && <p className="mt-1 text-xs font-medium text-rose-700">{post.error}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-2">{children(post)}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
