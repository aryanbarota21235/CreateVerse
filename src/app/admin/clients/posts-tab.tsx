"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, ImagePlus, Pencil, Send, Share2, Sparkles, Trash2, Type } from "lucide-react";
import { FIELD, LABEL, PLAIN, PRIMARY } from "@/lib/reviews/look";
import type { MetaState } from "@/lib/reviews/meta";
import { MAX_AI_POSTS, MAX_LIBRARY_PHOTOS, POST_GAPS, POST_KIND_NAME, POST_TEXT_LENGTH, kindsFor, postKind, type GooglePost, type LibraryPhoto, type PostChannel, type PostKind } from "@/lib/reviews/posts-types";
import { todayIST, type Plan, type ReviewBusiness } from "@/lib/reviews/types";
import { Pill, Problem, useAction } from "../ui";
import { OUTLINE, ServiceStrip, clientPath } from "./parts";
import SocialConnection from "./social-connection";

type Data = { posts: GooglePost[]; library: LibraryPhoto[]; ready: boolean; meta: MetaState | null; aiConfigured: boolean; pictureAi: boolean; paidUp: boolean };

/** The words that differ between Google posts and Instagram and Facebook posts. Everything else on the screen is the same. */
const WORDS = {
  google: {
    title: "Google posts", icon: ImagePlus, place: "Google listing", posted: "Posted on Google",
    intro: "A post on the client’s Google listing can be a photo with text, a photo only or text only. Scheduled posts go out by themselves at about 10 a.m. on their date.",
    textHint: "Don’t put a phone number in the text; Google rejects posts that have one.",
    done: "Posted on Google. It can take a few minutes to show on the listing.",
  },
  social: {
    title: "Instagram and Facebook", icon: Share2, place: "Instagram and Facebook Page", posted: "Posted",
    intro: "A post goes to the client’s Facebook Page and to their Instagram, as a photo with a caption or a photo only. Scheduled posts go out by themselves at about 10 a.m. on their date.",
    textHint: "Hashtags are fine here. A very tall or very wide photo is cut to fit Instagram.",
    done: "Posted. Open it from the Posted list to check how it looks.",
  },
} satisfies Record<PostChannel, object>;
type Tab = "ai" | "one" | "photos";
type View = "posted" | "waiting" | "make";
type Photo = { full: string; thumb: string; byAi?: boolean };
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
    if (full.width < 400 || full.height < 300) return "is too small (it needs at least 400 x 300)";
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

/**
 * Posts for the client's Google listing, or (channel "social") for their Instagram and Facebook Page:
 * AI makes a batch from the photo library, or you write one yourself.
 */
export default function PostsTab({ business, plan, channel = "google" }: { business: ReviewBusiness; plan?: Plan; channel?: PostChannel }) {
  const social = channel === "social";
  const words = WORDS[channel];
  const kinds = kindsFor(channel);
  /** A posts endpoint for this client and this kind of posts. */
  const api = useCallback((path = "") => `/api/admin/businesses/${business.id}/posts${path}${social ? "?channel=social" : ""}`, [business.id, social]);
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState<Tab>("ai");
  // Which list is open, as in Auto-replies; null picks one from what the client has.
  const [viewPick, setViewPick] = useState<View | null>(null);
  const [note, setNote] = useState("");
  // Make with AI
  const [count, setCount] = useState("5");
  const [gap, setGap] = useState("2");
  // Google posts can be text only; null until picked, then it follows the choice.
  const [textOnlyPick, setTextOnlyPick] = useState<boolean | null>(null);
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
  const [pictureIdea, setPictureIdea] = useState("");
  const [picturing, setPicturing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // Photos
  const [uploading, setUploading] = useState("");
  // Edit a waiting post
  const [editing, setEditing] = useState<{ id: string; text: string; date: string } | null>(null);
  const { run, busy, error } = useAction();

  const load = useCallback(async () => {
    try {
      const response = await fetch(api(), { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not load the posts.");
      setData(body as Data);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load the posts.");
    }
  }, [api]);
  useEffect(() => { load(); }, [load]);

  async function makeWithAi(event: React.FormEvent) {
    event.preventDefault();
    setNote("");
    setMaking(true);
    const result = await run(api("/ai"), "POST", { count: Number(count), gap: Number(gap), start, note: about, textOnly: aiTextOnly });
    setMaking(false);
    if (!result) return;
    const made = (result.posts as GooglePost[]).length;
    setNote(`${made} ${made === 1 ? "post" : "posts"} written and scheduled. Read them here; edit or delete any before its date.`);
    setAbout("");
    setViewPick("waiting");
    await load();
  }

  async function choosePhoto(file?: File) {
    setPhotoNote("");
    if (!file) return;
    const result = await readPhoto(file);
    if (typeof result === "string") setPhotoNote(`That photo ${result}. Choose another one.`);
    else setPhoto(result);
  }

  /** AI makes a picture from the idea typed (or from the post text). It is only shown here; nothing is saved until the post is scheduled. */
  async function makePicture() {
    setPicturing(true);
    setPhotoNote("");
    setNote("");
    const result = await run(api("/picture"), "POST", { idea: pictureIdea.trim() || text.trim().slice(0, 300) });
    if (typeof result?.image === "string") {
      // Through the same shrink-and-check path as a chosen photo, so Google gets a JPEG of the right size.
      const blob = await fetch(result.image).then((r) => r.blob()).catch(() => null);
      const made = blob ? await readPhoto(new File([blob], "ai-picture")) : "could not be opened as a photo";
      if (typeof made === "string") setPhotoNote(`The AI picture ${made}. Try again.`);
      else {
        setPhoto({ ...made, byAi: true });
        if (fileInput.current) fileInput.current.value = "";
      }
    }
    setPicturing(false);
  }

  async function draft() {
    setDrafting(true);
    setNote("");
    const result = await run(api("/caption"), "POST", { note: aiNote });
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
    const result = await run(api(), "POST", {
      date, text: wantsText ? text : "", writtenBy: wantsText && byAi ? "ai" : "admin",
      ...(wantsPhoto && photo ? { photo: photo.full, thumb: photo.thumb, aiPicture: Boolean(photo.byAi) } : {}),
    });
    if (!result) return;
    setPhoto(null);
    setPictureIdea("");
    setText("");
    setByAi(false);
    setAiNote("");
    if (fileInput.current) fileInput.current.value = "";
    const when = date === todayIST() ? "It goes out at the next daily run (about 10 a.m.); press Post now to send it straight away." : `It goes out on ${day(date)} at about 10 a.m.`;
    setNote(`Saved. ${when}${data?.paidUp ? "" : " Record a payment first, or it will wait."}`);
    setViewPick("waiting");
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
      if (await run(api("/library"), "POST", { photo: result.full, thumb: result.thumb })) added++;
      else { skipped.push(`${file.name} was not saved`); break; }
    }
    setUploading("");
    setNote(`${added} ${added === 1 ? "photo" : "photos"} added.${skipped.length ? ` Skipped: ${skipped.join("; ")}.` : ""}`);
    await load();
  }

  async function removePhoto(entry: LibraryPhoto) {
    if (!confirm("Remove this photo from the library?")) return;
    setNote("");
    await run(api(`/library/${entry.id}`), "DELETE");
    await load();
  }

  async function postNow(post: GooglePost) {
    if (!confirm(`Post this on ${business.name}'s ${words.place} now?`)) return;
    setNote("");
    const result = await run(api(`/${post.id}`), "POST");
    if (result && (result.post as GooglePost | null)?.status === "posted") setNote(words.done);
    await load();
  }

  async function removePost(post: GooglePost) {
    if (!confirm(post.sent?.facebook ? "Delete this post from the list? It is already on Facebook and stays there." : "Delete this post? It has not gone out yet.")) return;
    setNote("");
    await run(api(`/${post.id}`), "DELETE");
    await load();
  }

  async function saveEdit() {
    if (!editing) return;
    setNote("");
    if (await run(api(`/${editing.id}`), "PATCH", { text: editing.text, date: editing.date })) {
      setEditing(null);
      setNote("Post updated.");
      await load();
    }
  }

  if (!data) {
    return <>
      <ServiceStrip icon={words.icon} title={words.title} status={null} b={business} plan={plan} />
      <section className="rounded-[20px] bg-white p-5 ring-1 ring-[#102A43]/[0.06]">
        {loadError ? <Problem message={loadError} /> : <p className="text-sm text-slate-600">Loading posts…</p>}
      </section>
    </>;
  }

  const waiting = data.posts.filter((p) => p.status !== "posted").sort((a, b) => a.date.localeCompare(b.date));
  const done = data.posts.filter((p) => p.status === "posted").sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""));
  const photos = data.library;
  // Text only is the default for a Google client with no photos yet.
  const aiTextOnly = !social && (textOnlyPick ?? photos.length === 0);
  const tabs: [Tab, string][] = [["ai", "Make with AI"], ["one", "Write one"], ["photos", `Photos (${photos.length})`]];
  const last = waiting.filter((p) => p.status === "scheduled").at(-1)?.date;
  const failed = waiting.filter((p) => p.status === "failed").length;
  const scheduled = waiting.length - failed;
  const view: View = viewPick ?? (done.length ? "posted" : waiting.length ? "waiting" : "make");
  const views: [View, string][] = [["posted", `${words.posted} (${done.length})`], ["waiting", `Waiting to go out (${waiting.length})`], ["make", "Make posts"]];

  return (
    <>
      <ServiceStrip icon={words.icon} title={words.title} b={business} plan={plan}
        status={<Pill tone={failed ? "bad" : scheduled ? "good" : "plain"}>{failed ? `${failed} failed` : scheduled ? `${scheduled} scheduled` : "Nothing scheduled"}</Pill>} />
      {social && data.meta
        ? <SocialConnection key={`${data.meta.connected}-${data.meta.expired}-${data.meta.page?.id ?? ""}-${data.meta.pages.length}`} business={business} meta={data.meta} onChanged={load} />
        : !data.ready && <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900 ring-1 ring-amber-200">Connect the client’s Google account and choose the listing first, in <Link href={clientPath(business.id)} className="font-semibold underline">Overview → Google connection</Link>. You can prepare posts now; they go out once Google is connected.</p>}
      {data.ready && !data.paidUp && <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900 ring-1 ring-amber-200">No payment covers today. Posts wait until a <Link href={clientPath(business.id, "payments")} className="font-semibold underline">payment is recorded</Link>.</p>}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="tablist" aria-label={words.title} className="flex flex-wrap gap-1 rounded-xl bg-white p-1 ring-1 ring-[#102A43]/[0.08]">
          {views.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={view === key} onClick={() => { setViewPick(key); setNote(""); }}
              className={`h-9 rounded-lg px-3.5 text-sm font-semibold ${view === key ? "bg-[#102A43] text-white" : "text-slate-600 hover:bg-slate-100"}`}>
              {label}
            </button>
          ))}
        </div>
        <p className="text-[13px] text-slate-500">Scheduled posts go out by themselves at about 10 a.m. on their date.</p>
      </div>
      {note && <p role="status" className="rounded-xl bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">{note}</p>}
      <Problem message={error || loadError || undefined} />

      {view === "make" && (
      <div className="max-w-2xl">
      <p className="text-[13px] text-slate-500">{words.intro}</p>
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
          <p className="text-sm text-slate-600">AI writes the posts{aiTextOnly ? " as text only" : ", takes photos from this client’s photo library"}, and spreads them over dates. They go out by themselves on their dates. You read them in the list below and can edit or delete any.</p>
          {!data.aiConfigured && <p className="text-xs font-medium text-amber-800">AI isn’t set up on the server yet (GEMINI_API_KEY in Vercel). Use Write one for now.</p>}
          {!social && (
            <div role="radiogroup" aria-label="Posts with photos or text only" className="mt-3 flex flex-wrap gap-1.5">
              {([[false, "With photos"], [true, "Text only"]] as const).map(([only, label]) => (
                <button key={label} type="button" role="radio" aria-checked={aiTextOnly === only} onClick={() => setTextOnlyPick(only)}
                  className={`h-9 rounded-full border px-3.5 text-sm font-semibold transition-colors ${aiTextOnly === only ? "border-accent bg-sky-50 text-accent-dim" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {data.aiConfigured && !aiTextOnly && photos.length === 0 && (
            <p className="rounded-xl bg-sky-50 px-3.5 py-3 text-sm text-sky-900 ring-1 ring-sky-200">
              First add this client’s photos. <button type="button" onClick={() => setTab("photos")} className="font-semibold underline">Open Photos</button>
            </p>
          )}
          <fieldset disabled={busy || !data.aiConfigured || (!aiTextOnly && photos.length === 0)} className="mt-3 space-y-3">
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
            {!aiTextOnly && photos.length > 0 && photos.length < Number(count) && <p className="text-xs text-slate-500">The library has {photos.length} {photos.length === 1 ? "photo" : "photos"}, so photos will repeat. Add more in Photos for variety.</p>}
          </fieldset>
        </form>
      )}

      {tab === "one" && (
        <form onSubmit={scheduleOne} className={`${CARD} mt-3`}>
          <fieldset disabled={busy} className="space-y-3">
            <div>
              <span className={LABEL}>Kind of post</span>
              <div role="radiogroup" aria-label="Kind of post" className="flex flex-wrap gap-1.5">
                {kinds.map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
                    className={`h-9 rounded-full border px-3.5 text-sm font-semibold transition-colors ${kind === k ? "border-accent bg-sky-50 text-accent-dim" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}>
                    {POST_KIND_NAME[k]}
                  </button>
                ))}
              </div>
              {kind === "photo" && !social && <p className="mt-1 text-xs text-amber-800">Google may refuse a post with no text. If it does, the post shows as failed and you can add a line of text.</p>}
            </div>
            {wantsPhoto && <div>
              <span className={LABEL}>Photo</span>
              <div className="flex flex-wrap items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photo && (photo.byAi
                  ? <img src={photo.full} alt="Picture made by AI" className="h-44 w-auto max-w-full rounded-xl object-cover ring-1 ring-slate-200" />
                  : <img src={photo.thumb} alt="Chosen photo" className="h-20 w-20 rounded-xl object-cover ring-1 ring-slate-200" />)}
                <input ref={fileInput} id="post-photo" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => choosePhoto(e.target.files?.[0])} />
                <label htmlFor="post-photo" className={`${OUTLINE} cursor-pointer`}><ImagePlus size={15} /> {photo ? "Change photo" : "Choose photo"}</label>
              </div>
              {photoNote && <p className="mt-1 text-xs font-medium text-rose-700">{photoNote}</p>}
              <div className="mt-3 rounded-xl bg-slate-50 p-3">
                <label htmlFor="post-picture-idea" className="mb-1 block text-xs font-semibold text-slate-600">Or let AI make a picture{data.pictureAi ? "" : " (not set up yet)"}</label>
                <div className="flex flex-wrap gap-2">
                  <input id="post-picture-idea" className={`${FIELD} min-w-48 flex-1`} maxLength={300} disabled={!data.pictureAi} value={pictureIdea} onChange={(e) => setPictureIdea(e.target.value)} placeholder="What should it show? e.g. a box of fresh kaju katli on the counter" />
                  <button type="button" className={OUTLINE} disabled={!data.pictureAi || picturing} onClick={makePicture}><Sparkles size={15} /> {picturing ? "Making… up to a minute" : photo?.byAi ? "Make another" : "Make picture"}</button>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  {data.pictureAi
                    ? "Each press makes one picture and costs about ₹3 on the Gemini key. Left empty, it follows the post text. An AI picture is made up: use it only if it shows what this business really offers."
                    : "Needs GEMINI_API_KEY on the server, with billing turned on. Until then, choose a photo."}
                </p>
              </div>
            </div>}
            {wantsText && <><div>
              <label htmlFor="post-text" className={LABEL}>Post text</label>
              <textarea id="post-text" rows={5} className={FIELD} maxLength={POST_TEXT_LENGTH} value={text} placeholder="Write it yourself, or let AI draft it below and then edit."
                onChange={(e) => { setText(e.target.value); if (!e.target.value) setByAi(false); }} />
              <p className="mt-1 text-xs text-slate-500">{text.length}/{POST_TEXT_LENGTH}. {words.textHint}</p>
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
              <button className={PRIMARY} disabled={busy || (wantsPhoto && !photo) || (wantsText && !text.trim()) || !date}>{busy && !drafting && !picturing ? "Saving…" : "Schedule post"}</button>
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
      )}

      {view === "waiting" && (
      <PostList first title="Waiting to go out" empty="Nothing is scheduled." posts={waiting} editing={editing} setEditing={setEditing} onSave={saveEdit} busy={busy}>
        {(post) => (
          <>
            <button type="button" className={`${OUTLINE} h-9`} disabled={busy || !data.ready || post.status === "posting"} onClick={() => postNow(post)}><Send size={14} /> {post.status === "failed" ? "Try again now" : "Post now"}</button>
            <button type="button" className={`${PLAIN} h-9`} disabled={busy || post.status === "posting"} onClick={() => setEditing({ id: post.id, text: post.text, date: post.date < todayIST() ? todayIST() : post.date })}><Pencil size={14} /> Edit</button>
            <button type="button" aria-label="Delete post" className="flex size-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700" disabled={busy || post.status === "posting"} onClick={() => removePost(post)}><Trash2 size={16} /></button>
          </>
        )}
      </PostList>
      )}
      {view === "posted" && (
      <PostList first title={words.posted} empty="No posts have gone out yet." posts={done}>
        {(post) => <>
          {post.googleUrl && <a className={`${PLAIN} h-9`} href={post.googleUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} /> View on Google</a>}
          {post.sent?.facebook && <a className={`${PLAIN} h-9`} href={post.sent.facebook} target="_blank" rel="noreferrer"><ExternalLink size={14} /> View on Facebook</a>}
          {post.sent?.instagram && <a className={`${PLAIN} h-9`} href={post.sent.instagram} target="_blank" rel="noreferrer"><ExternalLink size={14} /> View on Instagram</a>}
        </>}
      </PostList>
      )}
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
                    {post.aiPicture && <span className="rounded-full bg-slate-100 px-2 py-px text-slate-600">AI picture</span>}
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
                      {post.status !== "posted" && post.sent?.facebook && <p className="mt-1 text-xs text-slate-500">Already on Facebook: <a className="font-semibold text-accent-dim hover:underline" href={post.sent.facebook} target="_blank" rel="noreferrer">view it</a>.</p>}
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
