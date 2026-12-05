"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, ImagePlus, Pencil, Send, Sparkles, Trash2, Type } from "lucide-react";
import { FIELD, LABEL, PLAIN, PRIMARY } from "@/lib/reviews/look";
import { MAX_AI_POSTS, MAX_LIBRARY_PHOTOS, POST_GAPS, POST_KINDS, POST_KIND_NAME, POST_TEXT_LENGTH, postKind, type GooglePost, type LibraryPhoto, type PostKind } from "@/lib/reviews/posts-types";
import { hasReviewReplies, todayIST, type Plan, type ReviewBusiness } from "@/lib/reviews/types";
import { Pill, Problem, useAction } from "../ui";
import { OUTLINE, ServiceStrip, clientPath } from "./parts";
import ReplySettings from "./reply-settings";

type Data = { posts: GooglePost[]; library: LibraryPhoto[]; ready: boolean; aiConfigured: boolean; paidUp: boolean };
type Tab = "ai" | "one" | "photos";
type Photo = { full: string; thumb: string };
const CARD = "space-y-3 rounded-2xl bg-white p-4 ring-1 ring-[#102A43]/[0.08]";
const day = (d: string) => new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const GAP_WORDS: Record<number, string> = { 1: "Every day", 2: "Every 2 days", 3: "Every 3 days", 7: "Once a week" };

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

/** A photo ready to send, or a sentence saying why it can't be used. */
async function readPhoto(file: File): Promise<Photo | string> {
  try {
    const full = await toJpeg(file, 1600, 0.85);
    if (full.width < 400 || full.height < 300) return "is too small for Google (it needs at least 400 x 300)";
    return { full: full.url, thumb: (await toJpeg(file, 240, 0.7)).url };
  } catch {
    return "could not be opened as a photo";
  }
}

const STATUS: Record<GooglePost["status"], { label: string; tone: string }> = {
  scheduled: { label: "Scheduled", tone: "bg-sky-100 text-sky-800" },
  posting: { label: "Posting…", tone: "bg-amber-100 text-amber-800" },
  posted: { label: "Posted", tone: "bg-emerald-100 text-emerald-800" },
  failed: { label: "Failed", tone: "bg-rose-100 text-rose-800" },
};

/** Photo posts for the client's Google listing: AI makes a batch from the photo library, or you write one yourself. */
export default function PostsTab({ business, plan }: { business: ReviewBusiness; plan?: Plan }) {
  const url = `/api/admin/businesses/${business.id}/posts`;
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState<Tab>("ai");
  const [showGoogle, setShowGoogle] = useState(false);
  const withReplies = hasReviewReplies(business);
  const [note, setNote] = useState("");
  // Make with AI
  const [count, setCount] = useState("5");
  const [gap, setGap] = useState("2");
  const [start, setStart] = useState(todayIST());
  const [about, setAbout] = useState("");
  const [making, setMaking] = useState(false);
  // Write one
  const [kind, setKind] = useState<PostKind>("photo-text");
  const wantsPhoto = kind !== "text";
  const wantsText = kind !== "photo";
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [photoNote, setPhotoNote] = useState("");
  const [text, setText] = useState("");
  const [byAi, setByAi] = useState(false);
  const [aiNote, setAiNote] = useState("");
  const [date, setDate] = useState(todayIST());
  const [drafting, setDrafting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // Photos
  const [uploading, setUploading] = useState("");
  // Edit a waiting post
  const [editing, setEditing] = useState<{ id: string; text: string; date: string } | null>(null);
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

  async function makeWithAi(event: React.FormEvent) {
    event.preventDefault();
    setNote("");
    setMaking(true);
    const result = await run(`${url}/ai`, "POST", { count: Number(count), gap: Number(gap), start, note: about });
    setMaking(false);
    if (!result) return;
    const made = (result.posts as GooglePost[]).length;
    setNote(`${made} ${made === 1 ? "post" : "posts"} written and scheduled. Read them below; edit or delete any before its date.`);
    setAbout("");
    await load();
  }

  async function choosePhoto(file?: File) {
    setPhotoNote("");
    if (!file) return;
    const result = await readPhoto(file);
    if (typeof result === "string") setPhotoNote(`That photo ${result}. Choose another one.`);
    else setPhoto(result);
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

  async function scheduleOne(event: React.FormEvent) {
    event.preventDefault();
    if ((wantsPhoto && !photo) || (wantsText && !text.trim())) return;
    setNote("");
    const result = await run(url, "POST", {
      date, text: wantsText ? text : "", writtenBy: wantsText && byAi ? "ai" : "admin",
      ...(wantsPhoto && photo ? { photo: photo.full, thumb: photo.thumb } : {}),
    });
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

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setNote("");
    const skipped: string[] = [];
    let added = 0;
    for (const [i, file] of [...files].entries()) {
      setUploading(`Adding photo ${i + 1} of ${files.length}…`);
      const result = await readPhoto(file);
      if (typeof result === "string") { skipped.push(`${file.name} ${result}`); continue; }
      if (await run(`${url}/library`, "POST", { photo: result.full, thumb: result.thumb })) added++;
      else { skipped.push(`${file.name} was not saved`); break; }
    }
    setUploading("");
    setNote(`${added} ${added === 1 ? "photo" : "photos"} added.${skipped.length ? ` Skipped: ${skipped.join("; ")}.` : ""}`);
    await load();
  }

  async function removePhoto(entry: LibraryPhoto) {
    if (!confirm("Remove this photo from the library?")) return;
    setNote("");
    await run(`${url}/library/${entry.id}`, "DELETE");
    await load();
  }

  async function postNow(post: GooglePost) {
    if (!confirm(`Post this on ${business.name}'s Google listing now?`)) return;
    setNote("");
    const result = await run(`${url}/${post.id}`, "POST");
    if (result && (result.post as GooglePost | null)?.status === "posted") setNote("Posted on Google. It can take a few minutes to show on the listing.");
    await load();
  }

  async function removePost(post: GooglePost) {
    if (!confirm("Delete this post? It has not gone out yet.")) return;
    setNote("");
    await run(`${url}/${post.id}`, "DELETE");
    await load();
  }

  async function saveEdit() {
    if (!editing) return;
    setNote("");
    if (await run(`${url}/${editing.id}`, "PATCH", { text: editing.text, date: editing.date })) {
      setEditing(null);
      setNote("Post updated.");
      await load();
    }
  }

  if (!data) {
    return <>
      <ServiceStrip icon={ImagePlus} title="Google posts" status={null} b={business} plan={plan} />
      <section className="rounded-[20px] bg-white p-5 ring-1 ring-[#102A43]/[0.06]">
        {loadError ? <Problem message={loadError} /> : <p className="text-sm text-slate-600">Loading posts…</p>}
      </section>
    </>;
  }

  const waiting = data.posts.filter((p) => p.status !== "posted").sort((a, b) => a.date.localeCompare(b.date));
  const done = data.posts.filter((p) => p.status === "posted").sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""));
  const photos = data.library;
  const tabs: [Tab, string][] = [["ai", "Make with AI"], ["one", "Write one"], ["photos", `Photos (${photos.length})`]];
  const last = waiting.filter((p) => p.status === "scheduled").at(-1)?.date;
  const failed = waiting.filter((p) => p.status === "failed").length;
  const scheduled = waiting.length - failed;

  return (
    <>
      <ServiceStrip icon={ImagePlus} title="Google posts" b={business} plan={plan}
        status={<Pill tone={failed ? "bad" : scheduled ? "good" : "plain"}>{failed ? `${failed} failed` : scheduled ? `${scheduled} scheduled` : "Nothing scheduled"}</Pill>} />
      {withReplies
        ? !data.ready && <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900 ring-1 ring-amber-200">Connect the client’s Google account and choose the location first, in <Link href={clientPath(business.id, "replies")} className="font-semibold underline">Auto-replies, Settings</Link>. You can prepare posts now; they go out once Google is connected.</p>
        : (
          <section className={`${CARD} p-5`}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="min-w-0 flex-1 text-base font-semibold tracking-tight text-[#102A43]">Google connection</h2>
              <Pill tone={data.ready ? "good" : "warn"}>{data.ready ? "Connected, listing chosen" : "Needs setting up"}</Pill>
              {data.ready && <button type="button" className={OUTLINE} aria-expanded={showGoogle} onClick={() => setShowGoogle((v) => !v)}>{showGoogle ? "Hide" : "Change"}</button>}
            </div>
            {!data.ready && <p className="mt-1 text-sm text-slate-600">Posts go out on the client’s own Google listing. Connect their Google account and choose the listing; you can prepare posts meanwhile.</p>}
            {(!data.ready || showGoogle) && <div className="mt-3"><ReplySettings business={business} connectionOnly onSaved={load} /></div>}
          </section>
        )}
      {data.ready && !data.paidUp && <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900 ring-1 ring-amber-200">No payment covers today. Posts wait until a <Link href={clientPath(business.id, "payments")} className="font-semibold underline">payment is recorded</Link>.</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
      <div className="lg:order-2">
      <p className="text-[13px] text-slate-500">A post on the client’s Google listing can be a photo with text, a photo only or text only. Scheduled posts go out by themselves at about 10 a.m. on their date.</p>
      <div role="tablist" aria-label="Add posts" className="mt-3 flex gap-1 rounded-xl bg-white p-1 ring-1 ring-[#102A43]/[0.08]">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`h-9 flex-1 rounded-lg px-2 text-sm font-semibold ${tab === key ? "bg-[#102A43] text-white" : "text-slate-600 hover:bg-slate-100"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "ai" && (
        <form onSubmit={makeWithAi} className={`${CARD} mt-3`}>
          <p className="text-sm text-slate-600">AI writes the posts, takes photos from this client’s photo library, and spreads them over dates. You read them in the list below and can edit or delete any.</p>
          {!data.aiConfigured && <p className="text-xs font-medium text-amber-800">AI isn’t set up on the server yet (GEMINI_API_KEY in Vercel). Use Write one for now.</p>}
          {data.aiConfigured && photos.length === 0 && (
            <p className="rounded-xl bg-sky-50 px-3.5 py-3 text-sm text-sky-900 ring-1 ring-sky-200">
              First add this client’s photos. <button type="button" onClick={() => setTab("photos")} className="font-semibold underline">Open Photos</button>
            </p>
          )}
          <fieldset disabled={busy || !data.aiConfigured || photos.length === 0} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ai-count" className={LABEL}>How many posts</label>
                <select id="ai-count" className={FIELD} value={count} onChange={(e) => setCount(e.target.value)}>
                  {Array.from({ length: MAX_AI_POSTS }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="ai-gap" className={LABEL}>How often</label>
                <select id="ai-gap" className={FIELD} value={gap} onChange={(e) => setGap(e.target.value)}>
                  {POST_GAPS.map((g) => <option key={g} value={g}>{GAP_WORDS[g]}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label htmlFor="ai-start" className={LABEL}>First post on</label>
                <input id="ai-start" type="date" required className={FIELD} min={todayIST()} value={start} onChange={(e) => setStart(e.target.value)} />
              </div>
            </div>
            <div>
              <label htmlFor="ai-about" className={LABEL}>What should they be about? (optional)</label>
              <textarea id="ai-about" rows={2} className={FIELD} maxLength={400} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="Example: winter collection, 10% off till 31 December, wedding season orders open" />
              <p className="mt-1 text-xs text-slate-500">Leave empty and AI writes about the business in general. It only mentions offers or prices you type here.{last ? ` Posts are already scheduled up to ${day(last)}.` : ""}</p>
            </div>
            <button className={PRIMARY}><Sparkles size={16} /> {making ? "Writing…" : `Make ${count} ${count === "1" ? "post" : "posts"}`}</button>
            {photos.length > 0 && photos.length < Number(count) && <p className="text-xs text-slate-500">The library has {photos.length} {photos.length === 1 ? "photo" : "photos"}, so photos will repeat. Add more in Photos for variety.</p>}
          </fieldset>
        </form>
      )}

      {tab === "one" && (
        <form onSubmit={scheduleOne} className={`${CARD} mt-3`}>
          <fieldset disabled={busy} className="space-y-3">
            <div>
              <span className={LABEL}>Kind of post</span>
              <div role="radiogroup" aria-label="Kind of post" className="flex flex-wrap gap-1.5">
                {POST_KINDS.map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
                    className={`h-9 rounded-full border px-3.5 text-sm font-semibold transition-colors ${kind === k ? "border-accent bg-sky-50 text-accent-dim" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}>
                    {POST_KIND_NAME[k]}
                  </button>
                ))}
              </div>
              {kind === "photo" && <p className="mt-1 text-xs text-amber-800">Google may refuse a post with no text. If it does, the post shows as failed and you can add a line of text.</p>}
            </div>
            {wantsPhoto && <div>
              <span className={LABEL}>Photo</span>
              <div className="flex flex-wrap items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photo && <img src={photo.thumb} alt="Chosen photo" className="h-20 w-20 rounded-xl object-cover ring-1 ring-slate-200" />}
                <input ref={fileInput} id="post-photo" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => choosePhoto(e.target.files?.[0])} />
                <label htmlFor="post-photo" className={`${OUTLINE} cursor-pointer`}><ImagePlus size={15} /> {photo ? "Change photo" : "Choose photo"}</label>
              </div>
              {photoNote && <p className="mt-1 text-xs font-medium text-rose-700">{photoNote}</p>}
            </div>}
            {wantsText && <><div>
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
            </div></>}
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="post-date" className={LABEL}>Post on</label>
                <input id="post-date" type="date" required className={FIELD} min={todayIST()} value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <button className={PRIMARY} disabled={busy || (wantsPhoto && !photo) || (wantsText && !text.trim()) || !date}>{busy && !drafting ? "Saving…" : "Schedule post"}</button>
            </div>
          </fieldset>
        </form>
      )}

      {tab === "photos" && (
        <div className={`${CARD} mt-3`}>
          <p className="text-sm text-slate-600">This client’s own photos (shop, products, team, work done). AI posts use them in turn, least used first. Up to {MAX_LIBRARY_PHOTOS}.</p>
          <div className="flex flex-wrap items-center gap-3">
            <input id="library-photos" type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy || Boolean(uploading)} onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
            <label htmlFor="library-photos" className={`${PRIMARY} cursor-pointer ${uploading ? "pointer-events-none opacity-60" : ""}`}><ImagePlus size={16} /> Add photos</label>
            {uploading && <span className="text-sm text-slate-600">{uploading}</span>}
          </div>
          {photos.length === 0 ? <p className="text-sm text-slate-500">No photos yet. Choose several at once.</p> : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4">
              {photos.map((entry) => (
                <li key={entry.id} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={entry.thumb} alt="" className="aspect-square w-full rounded-xl object-cover ring-1 ring-slate-200" />
                  <span className="absolute bottom-1 left-1 rounded-full bg-black/60 px-1.5 text-[10px] font-semibold text-white">used {entry.uses}×</span>
                  <button type="button" aria-label="Remove photo" disabled={busy} onClick={() => removePhoto(entry)} className="absolute right-1 top-1 flex size-7 items-center justify-center rounded-full bg-white/90 text-slate-600 shadow hover:text-rose-700"><Trash2 size={14} /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      </div>

      <div className="min-w-0 lg:order-1">
      {note && <p role="status" className="mb-3 rounded-xl bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">{note}</p>}
      <Problem message={error || loadError || undefined} />

      <PostList first title="Waiting to go out" empty="Nothing is scheduled." posts={waiting} editing={editing} setEditing={setEditing} onSave={saveEdit} busy={busy}>
        {(post) => (
          <>
            <button type="button" className={`${OUTLINE} h-9`} disabled={busy || !data.ready || post.status === "posting"} onClick={() => postNow(post)}><Send size={14} /> {post.status === "failed" ? "Try again now" : "Post now"}</button>
            <button type="button" className={`${PLAIN} h-9`} disabled={busy || post.status === "posting"} onClick={() => setEditing({ id: post.id, text: post.text, date: post.date < todayIST() ? todayIST() : post.date })}><Pencil size={14} /> Edit</button>
            <button type="button" aria-label="Delete post" className="flex size-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700" disabled={busy || post.status === "posting"} onClick={() => removePost(post)}><Trash2 size={16} /></button>
          </>
        )}
      </PostList>
      <PostList title="Posted on Google" empty="No posts have gone out yet." posts={done}>
        {(post) => post.googleUrl ? <a className={`${PLAIN} h-9`} href={post.googleUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} /> View on Google</a> : null}
      </PostList>
      </div>
      </div>
    </>
  );
}

type Editing = { id: string; text: string; date: string } | null;

function PostList({ title, empty, posts, children, editing, setEditing, onSave, busy, first }: {
  title: string; empty: string; posts: GooglePost[]; children: (post: GooglePost) => React.ReactNode; first?: boolean;
  editing?: Editing; setEditing?: (value: Editing) => void; onSave?: () => void; busy?: boolean;
}) {
  return (
    <section className={first ? "" : "mt-5"}>
      <h3 className="text-[15px] font-semibold tracking-tight text-[#102A43]">{title} <span className="font-normal text-slate-500">({posts.length})</span></h3>
      {posts.length === 0 ? <p className="mt-1 text-sm text-slate-500">{empty}</p> : (
        <ul className="mt-2 space-y-2.5">
          {posts.map((post) => {
            const edit = editing?.id === post.id ? editing : null;
            return (
              <li key={post.id} className="flex gap-3 rounded-2xl bg-white p-3 ring-1 ring-[#102A43]/[0.08]">
                {post.thumb
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={post.thumb} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover ring-1 ring-slate-200" />
                  : <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-400 ring-1 ring-slate-200"><Type size={22} /></span>}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className={`rounded-full px-2 py-px font-semibold ${STATUS[post.status].tone}`}>{STATUS[post.status].label}</span>
                    {post.status === "posted" && post.postedAt ? `on ${day(post.postedAt)}` : `for ${day(post.date)}`}
                    <span className="rounded-full bg-slate-100 px-2 py-px text-slate-600">{POST_KIND_NAME[postKind(post)]}</span>
                    {post.text && <span className="rounded-full bg-slate-100 px-2 py-px text-slate-600">{post.writtenBy === "ai" ? "AI text" : "Written by you"}</span>}
                  </p>
                  {edit && setEditing ? (
                    <div className="mt-2 space-y-2">
                      <textarea aria-label="Post text" rows={5} className={FIELD} maxLength={POST_TEXT_LENGTH} value={edit.text} onChange={(e) => setEditing({ ...edit, text: e.target.value })} />
                      <div className="flex flex-wrap items-center gap-2">
                        <input aria-label="Post on" type="date" className={`${FIELD} w-auto`} min={todayIST()} value={edit.date} onChange={(e) => setEditing({ ...edit, date: e.target.value })} />
                        <button type="button" className={`${PRIMARY} h-9`} disabled={busy || (!edit.text.trim() && !post.thumb) || !edit.date} onClick={onSave}>Save</button>
                        <button type="button" className={`${PLAIN} h-9`} onClick={() => setEditing(null)}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {post.text ? <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{post.text}</p> : <p className="mt-1 text-sm italic text-slate-400">No text, photo only.</p>}
                      {post.error && <p className="mt-1 text-xs font-medium text-rose-700">{post.error}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-2">{children(post)}</div>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
