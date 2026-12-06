import Link from "next/link";
import { AlarmClock, ImagePlus, Inbox, ListChecks, MessageSquareReply } from "lucide-react";
import { listEnquiries, listSignups } from "@/lib/admin-data";
import { allPostedReplies } from "@/lib/reviews/auto-replies";
import { listPayments } from "@/lib/reviews/store";
import { channelOf, type GooglePost } from "@/lib/reviews/posts-types";
import { hasPosts, hasReviewReplies, hasSocial, inr, serviceNames, servicesOfOffering, type ReviewBusiness } from "@/lib/reviews/types";
import { dueOf, istDay, loadBoard, plural, postsState, short, socialState, waitingPosts } from "./board";
import { clientPath } from "./clients/parts";
import { About, PageHead, Panel, Pill, Tile, TABLE, TD, TH, TR, fmtDate, type Tone } from "./kit";

// The layout's title template only reaches pages below this one, so the full title is spelled out.
export const metadata = { title: { absolute: "Today · Admin | CreateVerse" } };

const LINK = "font-semibold text-slate-900 hover:text-accent-dim hover:underline";
const QUIET = "inline-flex h-8 items-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold text-accent-dim ring-1 ring-slate-200 transition-colors hover:bg-sky-50";
const NONE = "px-5 py-8 text-center text-sm text-slate-500";
const dayMonth = (day: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${day}T00:00:00+05:30`));
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/* Everything that needs the team today, across every client and service. */
export default async function Today() {
  const [board, signups, enquiries, payments, replyLog] = await Promise.all([loadBoard(), listSignups(), listEnquiries(), listPayments(), allPostedReplies()]);
  const { businesses, replyStatuses, google, meta, postsBy, socialBy, needs, today } = board;
  const nameOf = new Map(businesses.map((b) => [b.id, b.name]));
  const onDay = (iso: string | null) => Boolean(iso) && istDay(iso as string) === today;

  // Needs you: the same list each client shows on its own Overview.
  const todos = businesses.flatMap((b) => needs[b.id].map((need) => ({ b, need })));
  const todoClients = businesses.filter((b) => needs[b.id].length).length;

  // Posts, of both kinds. Only clients whose posts can go out (connected and paid) count as due or coming up;
  // the rest are held, and each of those clients is already in Needs you.
  const paidUntilOf = new Map(businesses.map((b) => [b.id, b.paidUntil]));
  function postRun(clients: ReviewBusiness[], canSend: (b: ReviewBusiness) => boolean, by: Record<string, GooglePost[]>) {
    const sending = clients.filter(canSend).flatMap((b) => by[b.id] ?? []);
    // Sent is sent: a post that went out today counts even if the client was disconnected or ran out since.
    const sentToday = clients.flatMap((b) => by[b.id] ?? []).filter((p) => p.status === "posted" && onDay(p.postedAt));
    const failedDue = sending.filter((p) => p.status === "failed" && p.date <= today);
    const waiting = waitingPosts(sending);
    const waitingDue = waiting.filter((p) => p.date <= today);
    const due = sentToday.length + failedDue.length + waitingDue.length;
    const result: [Tone, string] = failedDue.length ? ["bad", `${failedDue.length} failed`] : !due ? ["plain", "Nothing due"] : waitingDue.length ? ["plain", "Not run yet today"] : ["good", "No problems"];
    return { sentToday, waiting, due, result, held: waitingPosts(clients.filter((b) => !canSend(b)).flatMap((b) => by[b.id] ?? [])).length };
  }
  const googleRun = postRun(businesses.filter(hasPosts), (b) => postsState(b, google[b.id], [], today).on, postsBy);
  const socialRun = postRun(businesses.filter(hasSocial), (b) => socialState(b, meta[b.id], [], today).on, socialBy);
  const sentToday = googleRun.sentToday.length + socialRun.sentToday.length;
  const due = googleRun.due + socialRun.due;
  const waiting = waitingPosts([...googleRun.waiting, ...socialRun.waiting]);
  const held = googleRun.held + socialRun.held;

  // Auto-replies.
  const repliesToday = replyLog.filter((r) => nameOf.has(r.businessId) && onDay(r.createdAt));
  const replyClients = new Set(repliesToday.map((r) => r.businessId)).size;
  const replying = businesses.filter((b) => hasReviewReplies(b) && ["On", "Check failed"].includes(replyStatuses[b.id]));
  const checkedToday = replying.filter((b) => onDay(google[b.id]?.lastCheckAt ?? null)).length;
  const checkFailed = replying.filter((b) => replyStatuses[b.id] === "Check failed").length;

  // Payments: one paid-until date per client covers everything they have.
  const subs = businesses.map((b) => ({ b, ...dueOf(b, today) })).filter((x) => x.sub !== "Paused");
  const expiring = subs.filter((x) => x.sub === "Expiring").length;
  const expired = subs.filter((x) => x.sub === "Expired").length;
  const unpaid = subs.filter((x) => x.sub === "Unpaid").length;
  const paymentRows = subs
    .filter((x) => x.sub !== "Active" || daysBetween(today, x.b.paidUntil) <= 30)
    .sort((x, y) => (x.b.paidUntil || "0").localeCompare(y.b.paidUntil || "0"));
  const overdue = [expired && `${expired} expired`, unpaid && `${unpaid} not paid`].filter(Boolean).join(", ");
  const month = today.slice(0, 7);
  const liveIds = new Set(subs.filter((x) => x.sub === "Active" || x.sub === "Expiring").map((x) => x.b.id));
  // Only payments from clients that are paid up now (not deleted, paused or expired ones).
  const collected = payments.filter((p) => p.paidOn.startsWith(month) && liveIds.has(p.businessId)).reduce((n, p) => n + p.amountInr, 0);

  // Leads: the same people the Leads page and the sidebar badge count.
  const leads = [
    ...signups
      .filter((s) => s.status === "New" || s.status === "Contacted")
      .map((s) => ({ id: s.id, at: s.createdAt, name: s.businessName, place: s.city, who: [s.contactName, s.phone].filter(Boolean).join(" · "), wants: serviceNames(servicesOfOffering(s.offering ?? "qr")), called: s.status === "Contacted" })),
    ...enquiries
      .filter((e) => e.status === "New")
      .map((e) => ({ id: e.id, at: e.createdAt, name: e.company || e.name, place: "", who: [e.company ? e.name : "", e.phone].filter(Boolean).join(" · "), wants: e.service || "Website enquiry", called: false })),
  ].sort((x, y) => y.at.localeCompare(x.at));

  const longDate = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date());
  const replyResult: [Tone, string] = checkFailed ? ["bad", `${plural(checkFailed, "check")} failed`] : !replying.length ? ["plain", "Nothing to check"] : checkedToday < replying.length ? ["plain", "Not run yet today"] : ["good", "No problems"];

  return (
    <>
      <PageHead title="Today" sub={`${longDate}. Everything that needs the team, across every client and service.`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile label="Things to do" value={todos.length} sub={todos.length ? `Across ${plural(todoClients, "client")}` : "Nothing needs you"} icon={ListChecks} tone={todos.length ? "warn" : "plain"} href="#needs" />
        <Tile label="Posts sent today" value={sentToday} sub={due ? `Of ${due} due, at about 10 a.m.` : "None due today"} icon={ImagePlus} />
        <Tile label="Replies posted today" value={repliesToday.length} sub={repliesToday.length ? `For ${plural(replyClients, "client")}` : `${plural(replying.length, "client")} auto-replying`} icon={MessageSquareReply} />
        <Tile label="Payments due in 7 days" value={expiring} sub={overdue ? `Plus ${overdue}` : "None overdue"} icon={AlarmClock} tone={expiring || overdue ? "warn" : "plain"} href="#payments" />
        <Tile label="Leads waiting" value={leads.length} sub="Waiting for a call" icon={Inbox} tone={leads.length ? "brand" : "plain"} href="/admin/leads" />
      </div>

      <div id="needs" className="mt-4 scroll-mt-20">
        <Panel title="Needs you" count={todos.length}>
          {todos.length === 0 ? (
            <p className={NONE}>Nothing needs you right now.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className={TABLE}>
                <thead><tr><th className={TH}>Client</th><th className={TH}>About</th><th className={TH}>What</th><th className={TH}><span className="sr-only">Action</span></th></tr></thead>
                <tbody>
                  {todos.map(({ b, need }, i) => (
                    <tr key={`${b.id}-${i}`} className={TR}>
                      <td className={`${TD} whitespace-nowrap`}><Link href={clientPath(b.id)} className={LINK}>{b.name}</Link></td>
                      <td className={TD}><About what={need.about} /></td>
                      <td className={`${TD} min-w-64`}><div className="font-medium text-slate-900">{need.text}</div><div className="text-xs text-slate-500">{need.sub}</div></td>
                      <td className={`${TD} text-right`}><Link href={need.href} className={QUIET}>{need.action}</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Panel title="Today’s run" actions={<span className="text-xs text-slate-500">Runs every day at about 10 a.m.</span>}>
          <div className="overflow-x-auto">
            <table className={TABLE}>
              <thead><tr><th className={TH}>Service</th><th className={TH}>Checked</th><th className={TH}>Done</th><th className={TH}>Result</th></tr></thead>
              <tbody>
                <tr className={TR}>
                  <td className={TD}><About what="replies" /></td>
                  <td className={`${TD} whitespace-nowrap`}>{checkedToday} of {plural(replying.length, "client")}</td>
                  <td className={`${TD} whitespace-nowrap`}>{plural(repliesToday.length, "reply", "replies")} posted</td>
                  <td className={TD}><Pill tone={replyResult[0]}>{replyResult[1]}</Pill></td>
                </tr>
                {([["posts", googleRun, "sent to Google"], ["social", socialRun, "sent"]] as const).map(([service, run, sent]) => (
                  <tr key={service} className={TR}>
                    <td className={TD}><About what={service} /></td>
                    <td className={`${TD} whitespace-nowrap`}>{plural(run.due, "post")} due</td>
                    <td className={`${TD} whitespace-nowrap`}>{run.sentToday.length} {sent}</td>
                    <td className={TD}><Pill tone={run.result[0]}>{run.result[1]}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Posts going out next" count={waiting.length}>
          {waiting.length === 0 ? (
            <p className={NONE}>No posts are scheduled.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className={TABLE}>
                <thead><tr><th className={TH}>Date</th><th className={TH}>Client</th><th className={TH}>Goes to</th><th className={TH}>Post</th></tr></thead>
                <tbody>
                  {waiting.slice(0, 6).map((p) => (
                    <tr key={p.id} className={TR}>
                      <td className={`${TD} whitespace-nowrap`}>
                        {p.date === today ? "Today" : dayMonth(p.date)}
                        {p.date > (paidUntilOf.get(p.businessId) ?? "") && <div className="text-xs font-semibold text-amber-700">Only if renewed</div>}
                      </td>
                      <td className={`${TD} whitespace-nowrap`}><Link href={clientPath(p.businessId, channelOf(p) === "social" ? "social" : "posts")} className={LINK}>{nameOf.get(p.businessId)}</Link></td>
                      <td className={`${TD} whitespace-nowrap`}><About what={channelOf(p) === "social" ? "social" : "posts"} /></td>
                      <td className={`${TD} text-slate-600`}>{p.text ? `“${short(p.text, 48)}”` : <span className="text-slate-400">Photo only</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {(waiting.length > 6 || held > 0) && (
            <p className="border-t border-[#102A43]/[0.05] px-5 py-2.5 text-xs text-slate-500">
              {[waiting.length > 6 && `And ${waiting.length - 6} more after these.`, held > 0 && `${plural(held, "more post")} held back until the client is connected and paid: see Needs you.`].filter(Boolean).join(" ")}
            </p>
          )}
        </Panel>

        <div id="payments" className="min-w-0 scroll-mt-20">
          <Panel title="Payments coming up" count={paymentRows.length} actions={<span className="text-xs text-slate-500">Collected this month: <span className="font-semibold text-slate-800">{inr(collected)}</span></span>}>
            {paymentRows.length === 0 ? (
              <p className={NONE}>No payment is due in the next 30 days.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className={TABLE}>
                  <thead><tr><th className={TH}>Client</th><th className={TH}>Has</th><th className={TH}>Paid until</th><th className={TH}><span className="sr-only">When</span></th></tr></thead>
                  <tbody>
                    {paymentRows.map(({ b, tone, label }) => {
                      return (
                        <tr key={b.id} className={TR}>
                          <td className={`${TD} min-w-40`}><Link href={clientPath(b.id, "payments")} className={LINK}>{b.name}</Link></td>
                          <td className={`${TD} whitespace-nowrap text-slate-600`}>{serviceNames(b.sold)}</td>
                          <td className={`${TD} whitespace-nowrap`}>{fmtDate(b.paidUntil)}</td>
                          <td className={`${TD} text-right`}><Pill tone={tone}>{label}</Pill></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <Panel title="Leads waiting" count={leads.length} actions={<Link href="/admin/leads" className="text-xs font-semibold text-accent-dim hover:underline">All leads</Link>}>
          {leads.length === 0 ? (
            <p className={NONE}>No one is waiting for a call.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className={TABLE}>
                <thead><tr><th className={TH}>Business</th><th className={TH}>Wants</th><th className={TH}>Received</th></tr></thead>
                <tbody>
                  {leads.slice(0, 6).map((lead) => (
                    <tr key={lead.id} className={TR}>
                      <td className={TD}>
                        <div><span className="font-semibold text-slate-900">{lead.name}</span>{lead.place ? `, ${lead.place}` : ""}</div>
                        {lead.who && <div className="text-xs text-slate-500">{lead.who}</div>}
                      </td>
                      <td className={`${TD} text-slate-600`}>{lead.wants}{lead.called && <div className="text-xs text-slate-400">Called once</div>}</td>
                      <td className={`${TD} whitespace-nowrap text-slate-500`}>{istDay(lead.at) === today ? "Today" : dayMonth(istDay(lead.at))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {leads.length > 6 && <p className="border-t border-[#102A43]/[0.05] px-5 py-2.5 text-xs text-slate-500">And {leads.length - 6} more on the Leads page.</p>}
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
