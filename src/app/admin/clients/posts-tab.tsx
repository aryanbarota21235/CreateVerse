"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, ImagePlus, Pencil, Send, Share2, Trash2, Type } from "lucide-react";
import { FIELD, PLAIN, PRIMARY } from "@/lib/reviews/look";
import type { MetaState } from "@/lib/reviews/meta";
import { POST_KIND_NAME, POST_TEXT_LENGTH, kindsFor, postKind, type GooglePost, type LibraryPhoto, type PostChannel } from "@/lib/reviews/posts-types";
import { todayIST, type Plan, type ReviewBusiness } from "@/lib/reviews/types";
import { Pill, Problem, useAction } from "../ui";
import { OUTLINE, ServiceStrip, clientPath } from "./parts";
import PostPlanner from "./post-planner";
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
type View = "posted" | "waiting" | "plan";
const day = (d: string) => new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const STATUS: Record<GooglePost["status"], { label: string; tone: string }> = {
  scheduled: { label: "Scheduled", tone: "bg-sky-100 text-sky-800" },
  posting: { label: "Posting…", tone: "bg-amber-100 text-amber-800" },
  posted: { label: "Posted", tone: "bg-emerald-100 text-emerald-800" },
  failed: { label: "Failed", tone: "bg-rose-100 text-rose-800" },
};

/**
 * Posts for the client's Google listing, or (channel "social") for their Instagram and Facebook Page:
 * plan them day by day (written yourself or by AI), see what is scheduled and what has gone out.
 */
export default function PostsTab({ business, plan, channel = "google" }: { business: ReviewBusiness; plan?: Plan; channel?: PostChannel }) {
  const social = channel === "social";
  const words = WORDS[channel];
  const kinds = kindsFor(channel);
  /** A posts endpoint for this client and this kind of posts. */
  const api = useCallback((path = "") => `/api/admin/businesses/${business.id}/posts${path}${social ? "?channel=social" : ""}`, [business.id, social]);
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState("");
  // Which list is open, as in Auto-replies; null picks one from what the client has.
  const [viewPick, setViewPick] = useState<View | null>(null);
  const [note, setNote] = useState("");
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
  const last = waiting.filter((p) => p.status === "scheduled").at(-1)?.date;
  const failed = waiting.filter((p) => p.status === "failed").length;
  const scheduled = waiting.length - failed;
  const view: View = viewPick ?? (done.length ? "posted" : waiting.length ? "waiting" : "plan");
  const views: [View, string][] = [["posted", `Posted (${done.length})`], ["waiting", `Scheduled (${waiting.length})`], ["plan", "Plan posts"]];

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
      </div>
      <ol className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-slate-600">
        <li><b>1.</b> In <b>Plan posts</b>, pick the dates and write each post (or let AI write it).</li>
        <li><b>2.</b> It waits in <b>Scheduled</b> with its date.</li>
        <li><b>3.</b> On that date at about 10 a.m. it goes to the {words.place} by itself{social ? "" : " (under Updates)"}. <b>Post now</b> sends one at once.</li>
      </ol>
      {note && <p role="status" className="rounded-xl bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">{note}</p>}
      <Problem message={error || loadError || undefined} />

      {/* Kept on the page while other tabs are open, so cards not scheduled yet are not lost. */}
      {(
        <div className={view === "plan" ? "max-w-3xl" : "hidden"}>
          <PostPlanner api={api} kinds={kinds} textHint={words.textHint} aiConfigured={data.aiConfigured} pictureAi={data.pictureAi} paidUp={data.paidUp}
            lastScheduled={last} onDone={async (message, all) => { setNote(message); if (all) setViewPick("waiting"); await load(); }} />
        </div>
      )}

      {view === "waiting" && (
      <PostList first title="Scheduled" empty="Nothing is scheduled. Write a post or make some with AI." posts={waiting} editing={editing} setEditing={setEditing} onSave={saveEdit} busy={busy}>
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
                    {post.status === "posted" && post.postedAt ? `on ${new Date(post.postedAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}` : `for ${day(post.date)}`}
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
