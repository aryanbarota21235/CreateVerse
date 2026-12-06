import Link from "next/link";
import { AlertTriangle, ImagePlus, IndianRupee, Link2, MessageSquareReply, QrCode, Share2, UserRound } from "lucide-react";
import { CARD, PRIMARY } from "@/lib/reviews/look";
import { postedReplies, replySettingsFor } from "@/lib/reviews/auto-replies";
import { getClientConnection, hasClientGoogleAccess } from "@/lib/reviews/google-connections";
import { listPosts } from "@/lib/reviews/google-posts";
import { metaStateFor } from "@/lib/reviews/meta";
import { REPLY_STATUS_TONE } from "@/lib/reviews/replies-types";
import { listPayments, statsByBusiness } from "@/lib/reviews/store";
import { hasPosts, hasReviewQr, hasReviewReplies, hasSocial, inr, subscriptionOf, usesGoogle } from "@/lib/reviews/types";
import { Panel, Pill, fmtDate, fmtDateTime } from "../../kit";
import { IconTile, NO_STATS, OUTLINE, SUB_TONE, clientPath, planLine, subWord } from "../parts";
import { needsOf, plural, postsState, short, socialState, waitingPosts } from "../../board";
import { clientFor, type ClientParams } from "./data";

type Icon = React.ComponentType<{ size?: number; strokeWidth?: number }>;
type Event = { at: string; icon: Icon; service: string; text: string };


function Stat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div>
      <div className="text-2xl font-semibold leading-tight text-[#102A43]">{value}</div>
      <div className="text-xs text-slate-500">{label}</div>
    </div>
  );
}

function Service({ icon, title, status, line, href, open, children }: { icon: Icon; title: string; status: React.ReactNode; line: string; href: string; open: string; children: React.ReactNode }) {
  return (
    <section className={`${CARD} flex flex-col gap-3.5 p-5`}>
      <div className="flex items-center gap-3">
        <IconTile icon={icon} />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-tight tracking-tight text-[#102A43]">{title}</h2>
          <div className="mt-1">{status}</div>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-7 gap-y-2">{children}</div>
      <p className="text-[13px] text-slate-500">{line}</p>
      <div className="mt-auto"><Link href={href} className={PRIMARY}>{open}</Link></div>
    </section>
  );
}

function NotTaken({ icon: Icon, title, line, href }: { icon: Icon; title: string; line: string; href: string }) {
  return (
    <section className="flex flex-col gap-3 rounded-[20px] border border-dashed border-[#102A43]/20 p-5">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-slate-400 ring-1 ring-slate-200"><Icon size={20} strokeWidth={1.8} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-tight tracking-tight text-slate-600">{title}</h2>
          <div className="mt-1"><Pill>Not taken</Pill></div>
        </div>
      </div>
      <p className="text-[13px] text-slate-500">{line}</p>
      <div className="mt-auto"><Link href={href} className={OUTLINE}>Change services or plan</Link></div>
    </section>
  );
}

export default async function ClientOverview({ params }: ClientParams) {
  const { id } = await params;
  const { b, plan, replyStatus } = await clientFor(id);
  const qr = hasReviewQr(b);
  const replies = hasReviewReplies(b);
  const hasPostsService = hasPosts(b);
  const google = usesGoogle(b);
  const social = hasSocial(b);
  const [allStats, payments, posts, socialPosts, meta, log, settings, connection] = await Promise.all([
    qr ? statsByBusiness() : null,
    listPayments(id),
    hasPostsService ? listPosts(id) : [],
    social ? listPosts(id, "social") : [],
    social ? metaStateFor(b) : null,
    replies ? postedReplies(id) : [],
    google ? replySettingsFor(b) : null,
    google ? getClientConnection(b) : null,
  ]);
  const stats = allStats?.[id] ?? NO_STATS;
  const sub = subscriptionOf(b);
  const failed = posts.filter((p) => p.status === "failed");
  const waiting = waitingPosts(posts);
  const posted = posts.filter((p) => p.status === "posted");

  const connected = google && hasClientGoogleAccess(connection);
  const googleTab = clientPath(id, replies ? "replies" : "posts");
  const pay = clientPath(id, "payments");
  const needs = needsOf(b, { replyStatus, google: { connected: Boolean(connected), locationId: settings?.locationId ?? "" }, posts, meta: meta ?? undefined, socialPosts });
  const socialWord = socialState(b, meta ?? undefined, socialPosts);
  const socialWaiting = waitingPosts(socialPosts);
  const socialPosted = socialPosts.filter((p) => p.status === "posted");
  const socialFailed = socialPosts.filter((p) => p.status === "failed");

  const events: Event[] = [
    ...payments.map((p) => ({ at: p.paidOn, icon: IndianRupee, service: "Payments", text: `${inr(p.amountInr)} recorded for ${plural(p.months, "month")} (${p.method}).` })),
    ...log.map((r) => ({ at: r.createdAt, icon: MessageSquareReply, service: "Auto-replies", text: `replied to a ${r.stars}★ review${r.reviewer ? ` from ${r.reviewer.replace(/\.+$/, "")}` : ""}.` })),
    ...posted.map((p) => ({ at: p.postedAt || p.date, icon: ImagePlus, service: "Google posts", text: p.text ? `sent a post: “${short(p.text, 60)}”` : "sent a photo-only post." })),
    ...failed.map((p) => ({ at: p.date, icon: ImagePlus, service: "Google posts", text: `could not send the post for ${fmtDate(p.date)}.` })),
    ...socialPosted.map((p) => ({ at: p.postedAt || p.date, icon: Share2, service: "Instagram and Facebook", text: p.text ? `sent a post: “${short(p.text, 60)}”` : "sent a photo-only post." })),
    ...socialFailed.map((p) => ({ at: p.date, icon: Share2, service: "Instagram and Facebook", text: `could not send the post for ${fmtDate(p.date)}.` })),
  ].sort((x, y) => y.at.localeCompare(x.at)).slice(0, 8);

  // The same word the Clients list shows, so the two never disagree.
  const postsWord = postsState(b, { connected: Boolean(connected), locationId: settings?.locationId ?? "" }, posts);

  return (
    <>
      {needs.length > 0 && (
        <Panel title="Needs you" count={needs.length}>
          <ul>
            {needs.map((n) => (
              <li key={n.text} className="flex flex-wrap items-center gap-3 border-b border-[#102A43]/[0.05] px-5 py-3 last:border-b-0">
                <span className="text-amber-600"><AlertTriangle size={18} strokeWidth={1.8} aria-hidden /></span>
                <div className="min-w-0 flex-1 basis-72">
                  <p className="font-semibold text-[#102A43]">{n.text}</p>
                  <p className="text-[13px] text-slate-500">{n.sub}</p>
                </div>
                <Link href={n.href} className={OUTLINE}>{n.action}</Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {qr ? (
          <Service icon={QrCode} title="Review QR" status={<Pill tone={SUB_TONE[sub]}>{subWord(b)}</Pill>} href={clientPath(id, "qr")} open="Open Review QR"
            line={sub === "Paused" ? "The QR is paused: customers see “not active”." : `Link: /r/${b.slug}`}>
            <Stat value={stats.scans} label={stats.scans === 1 ? "customer rated" : "customers rated"} />
            <Stat value={stats.copied} label="sent to Google" />
          </Service>
        ) : (
          <NotTaken icon={QrCode} title="Review QR" line="A counter QR that turns happy customers into Google reviews." href={pay} />
        )}
        {replies ? (
          <Service icon={MessageSquareReply} title="Auto-replies" status={replyStatus && <Pill tone={REPLY_STATUS_TONE[replyStatus]}>{replyStatus}</Pill>} href={clientPath(id, "replies")} open="Open Auto-replies"
            line={settings?.lastCheckAt ? `Last check ${fmtDateTime(settings.lastCheckAt)}, ${plural(settings.lastPosted, "reply", "replies")} posted then.` : "No check has run yet."}>
            <Stat value={log.length} label={log.length === 1 ? "reply posted" : "replies posted"} />
          </Service>
        ) : (
          <NotTaken icon={MessageSquareReply} title="Auto-replies" line="Every new Google review gets a reply, every day." href={pay} />
        )}
        {hasPostsService ? (
          <Service icon={ImagePlus} title="Google posts" status={<Pill tone={postsWord.tone}>{postsWord.label}</Pill>} href={clientPath(id, "posts")} open="Open Google posts"
            line={!connected ? "The client has not connected their Google account yet." : !settings?.locationId ? "Choose the Google listing first. Posts wait until then." : waiting.length ? `Next post goes out on ${fmtDate(waiting[0].date)}.` : "No post is waiting to go out."}>
            <Stat value={waiting.length} label="waiting" />
            <Stat value={posted.length} label="posted" />
            {failed.length > 0 && <Stat value={failed.length} label="failed" />}
          </Service>
        ) : (
          <NotTaken icon={ImagePlus} title="Google posts" line="Posts on the Google listing: photo with text, photo only or text only." href={pay} />
        )}
        {social ? (
          <Service icon={Share2} title="Instagram and Facebook" status={<Pill tone={socialWord.tone}>{socialWord.label}</Pill>} href={clientPath(id, "social")} open="Open Instagram and Facebook"
            line={!meta?.page ? "The client has not connected their Facebook Page yet." : meta.expired ? "Facebook no longer accepts the client's sign-in. Send them a new connect link." : `Page: ${meta.page.name}. ${meta.page.igId ? `Instagram: ${meta.page.igUsername ? `@${meta.page.igUsername}` : "linked"}.` : "Instagram is not linked, so posts go to Facebook only."}`}>
            <Stat value={socialWaiting.length} label="waiting" />
            <Stat value={socialPosted.length} label="posted" />
            {socialFailed.length > 0 && <Stat value={socialFailed.length} label="failed" />}
          </Service>
        ) : (
          <NotTaken icon={Share2} title="Instagram and Facebook" line="Photo posts on the client’s Instagram and Facebook Page, made and scheduled by us." href={pay} />
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <Panel title="What happened lately" className="lg:col-span-2">
          {events.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">Nothing yet. Payments, replies and posts show up here.</p>
          ) : (
            <ul>
              {events.map((e, i) => (
                <li key={i} className="flex items-start gap-3 border-b border-[#102A43]/[0.05] px-5 py-3 last:border-b-0">
                  <span className="mt-0.5 text-slate-400"><e.icon size={16} strokeWidth={1.8} /></span>
                  <p className="min-w-0 flex-1 text-slate-700"><span className="font-semibold text-[#102A43]">{e.service}</span> {e.text}</p>
                  <span className="whitespace-nowrap text-xs text-slate-500">{fmtDate(e.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-4">
          {google && (
            <section className={`${CARD} space-y-2.5 p-5`}>
              <div className="flex items-center gap-3">
                <IconTile icon={Link2} />
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-semibold leading-tight tracking-tight text-[#102A43]">Google connection</h2>
                  <div className="mt-1"><Pill tone={connected ? "good" : "warn"}>{connected ? "Connected" : "Not connected"}</Pill></div>
                </div>
              </div>
              <p className="text-[13px] text-slate-500">
                {connected
                  ? settings?.locationId ? "The Google account is connected and the listing is chosen." : "The Google account is connected. The listing is not chosen yet."
                  : "The client has not connected their Google account yet."}{" "}
                Auto-replies and Google posts both use this one connection.
              </p>
              <Link href={googleTab} className={OUTLINE}>{connected ? "Connection and listing" : "Connect Google"}</Link>
            </section>
          )}
          <section className={`${CARD} space-y-2.5 p-5`}>
            <div className="flex items-center gap-3">
              <IconTile icon={UserRound} />
              <h2 className="min-w-0 flex-1 text-base font-semibold tracking-tight text-[#102A43]">Contact and plan</h2>
            </div>
            <dl className="space-y-1 text-[13px]">
              <div className="flex gap-2"><dt className="w-16 shrink-0 text-slate-500">Person</dt><dd className="min-w-0 break-words text-slate-800">{b.contactName || "—"}</dd></div>
              <div className="flex gap-2"><dt className="w-16 shrink-0 text-slate-500">Phone</dt><dd className="min-w-0 break-words text-slate-800">{b.phone ? <a href={`tel:${b.phone}`} className="text-accent-dim hover:underline">{b.phone}</a> : "—"}</dd></div>
              <div className="flex gap-2"><dt className="w-16 shrink-0 text-slate-500">Email</dt><dd className="min-w-0 break-all text-slate-800">{b.email || "—"}</dd></div>
              <div className="flex gap-2"><dt className="w-16 shrink-0 text-slate-500">Plan</dt><dd className="min-w-0 break-words text-slate-800">{planLine(plan)}</dd></div>
            </dl>
            <Link href={clientPath(id, "details")} className={OUTLINE}>Edit details</Link>
          </section>
        </div>
      </div>
    </>
  );
}
