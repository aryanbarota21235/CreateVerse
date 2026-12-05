import Link from "next/link";
import { AlertTriangle, ImagePlus, IndianRupee, Link2, MessageSquareReply, QrCode, UserRound } from "lucide-react";
import { CARD, PRIMARY } from "@/lib/reviews/look";
import { postedReplies, replySettingsFor } from "@/lib/reviews/auto-replies";
import { getClientConnection, hasClientGoogleAccess } from "@/lib/reviews/google-connections";
import { listPosts } from "@/lib/reviews/google-posts";
import { REPLY_STATUS_TONE } from "@/lib/reviews/replies-types";
import { listPayments, statsByBusiness } from "@/lib/reviews/store";
import { hasPosts, hasReviewQr, hasReviewReplies, inr, subscriptionOf, usesGoogle } from "@/lib/reviews/types";
import { Panel, Pill, fmtDate, fmtDateTime, type Tone } from "../../kit";
import { IconTile, NO_STATS, OUTLINE, REPLY_NEXT, SUB_TONE, clientPath, planLine, subWord } from "../parts";
import { clientFor, type ClientParams } from "./data";

type Icon = React.ComponentType<{ size?: number; strokeWidth?: number }>;
type Need = { text: string; sub: string; action: string; href: string };
type Event = { at: string; icon: Icon; service: string; text: string };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const short = (text: string, max = 70) => (text.length > max ? `${text.slice(0, max).trimEnd()}…` : text);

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
  const [allStats, payments, posts, log, settings, connection] = await Promise.all([
    qr ? statsByBusiness() : null,
    listPayments(id),
    hasPostsService ? listPosts(id) : [],
    replies ? postedReplies(id) : [],
    google ? replySettingsFor(b) : null,
    google ? getClientConnection(b) : null,
  ]);
  const stats = allStats?.[id] ?? NO_STATS;
  const sub = subscriptionOf(b);
  const failed = posts.filter((p) => p.status === "failed");
  const waiting = posts.filter((p) => p.status === "scheduled" || p.status === "posting").sort((x, y) => x.date.localeCompare(y.date));
  const posted = posts.filter((p) => p.status === "posted");
  const afterPlan = b.paidUntil ? waiting.filter((p) => p.date > b.paidUntil) : [];

  const connected = google && hasClientGoogleAccess(connection);
  const googleTab = clientPath(id, replies ? "replies" : "posts");
  const needs: Need[] = [];
  const pay = clientPath(id, "payments");
  if (sub === "Unpaid") needs.push({ text: "No payment recorded", sub: "Nothing runs for this client until a payment is recorded.", action: "Record payment", href: pay });
  if (sub === "Expired") needs.push({ text: `The plan ended on ${fmtDate(b.paidUntil)}`, sub: qr ? "The QR page shows “not active” and no replies or posts go out." : "No replies or posts go out until a payment is recorded.", action: "Record payment", href: pay });
  if (sub === "Expiring") needs.push({ text: `The plan ends on ${fmtDate(b.paidUntil)}`, sub: "Renew it before then so nothing stops.", action: "Record payment", href: pay });
  if (replyStatus && ["Connect Google", "Choose location", "Approval needed", "Check failed"].includes(replyStatus))
    needs.push({ text: `Auto-replies: ${replyStatus}`, sub: REPLY_NEXT[replyStatus], action: "Open Auto-replies", href: clientPath(id, "replies") });
  if (hasPostsService && !replies && (!connected || !settings?.locationId))
    needs.push({ text: connected ? "Google posts: choose the listing" : "Google posts: connect Google", sub: connected ? "Pick this client’s Google listing so posts can go out." : "Send the client the Google connect link from the Google posts tab.", action: "Open Google posts", href: clientPath(id, "posts") });
  if (failed.length) needs.push({ text: `${plural(failed.length, "post")} did not go out`, sub: short(failed[0].error || "Open Google posts to see why and try again."), action: "Open Google posts", href: clientPath(id, "posts") });
  if (afterPlan.length && sub !== "Expired")
    needs.push({ text: `${plural(afterPlan.length, "waiting post")} dated after the plan ends`, sub: `The plan ends on ${fmtDate(b.paidUntil)}. Later posts go out only if it is renewed.`, action: "Record payment", href: pay });

  const events: Event[] = [
    ...payments.map((p) => ({ at: p.paidOn, icon: IndianRupee, service: "Payments", text: `${inr(p.amountInr)} recorded for ${plural(p.months, "month")} (${p.method}).` })),
    ...log.map((r) => ({ at: r.createdAt, icon: MessageSquareReply, service: "Auto-replies", text: `replied to a ${r.stars}★ review${r.reviewer ? ` from ${r.reviewer.replace(/\.+$/, "")}` : ""}.` })),
    ...posted.map((p) => ({ at: p.postedAt || p.date, icon: ImagePlus, service: "Google posts", text: p.text ? `sent a post: “${short(p.text, 60)}”` : "sent a photo-only post." })),
    ...failed.map((p) => ({ at: p.date, icon: ImagePlus, service: "Google posts", text: `could not send the post for ${fmtDate(p.date)}.` })),
  ].sort((x, y) => y.at.localeCompare(x.at)).slice(0, 8);

  const postTone: Tone = failed.length ? "bad" : waiting.length ? "good" : "plain";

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

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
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
          <Service icon={ImagePlus} title="Google posts" status={<Pill tone={postTone}>{failed.length ? `${failed.length} failed` : waiting.length ? "Scheduled" : "Nothing scheduled"}</Pill>} href={clientPath(id, "posts")} open="Open Google posts"
            line={waiting.length ? `Next post goes out on ${fmtDate(waiting[0].date)}.` : "No post is waiting to go out."}>
            <Stat value={waiting.length} label="waiting" />
            <Stat value={posted.length} label="posted" />
            {failed.length > 0 && <Stat value={failed.length} label="failed" />}
          </Service>
        ) : (
          <NotTaken icon={ImagePlus} title="Google posts" line="Posts on the Google listing: photo with text, photo only or text only." href={pay} />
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
