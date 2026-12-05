import Link from "next/link";
import { Inbox, Store, AlarmClock, IndianRupee, MessageSquareText } from "lucide-react";
import { listEnquiries, listPlans, listSignups } from "@/lib/admin-data";
import { listBusinesses, listPayments } from "@/lib/reviews/store";
import { OFFERING_SHORT, hasReviewQr, serviceNames, inr, subscriptionOf, todayIST } from "@/lib/reviews/types";
import { replyStatusByBusiness } from "@/lib/reviews/auto-replies";
import { REPLY_STATUS_TONE } from "@/lib/reviews/replies-types";
import { PageHead, Panel, Pill, Tile, TABLE, TD, TH, TR, fmtDate } from "./kit";

export const metadata = { title: "Overview" };

export default async function Overview() {
  const [signups, businesses, payments, enquiries, plans] = await Promise.all([
    listSignups(),
    listBusinesses(),
    listPayments(),
    listEnquiries(),
    listPlans(),
  ]);
  const today = todayIST();
  const month = today.slice(0, 7);
  const subs = businesses.map((b) => ({ b, s: subscriptionOf(b, today) }));
  const liveIds = new Set(subs.filter((x) => x.s === "Active" || x.s === "Expiring").map((x) => x.b.id));
  const live = liveIds.size;
  const attention = subs.filter((x) => x.s === "Expiring" || x.s === "Expired" || x.s === "Unpaid");
  // Only payments from clients that are live now (not deleted, paused or expired ones).
  const paidThisMonth = payments.filter((p) => p.paidOn.startsWith(month) && liveIds.has(p.businessId));
  const collected = paidThisMonth.reduce((n, p) => n + p.amountInr, 0);
  const payers = new Set(paidThisMonth.map((p) => p.businessId)).size;
  const newSignups = signups.filter((s) => s.status === "New");
  const newEnquiries = enquiries.filter((e) => e.status === "New").length;
  const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? "—";
  const replyStatuses = await replyStatusByBusiness(businesses);
  const liveQr = businesses.filter((b) => liveIds.has(b.id) && hasReviewQr(b)).length;
  const repliesOn = Object.values(replyStatuses).filter((s) => s === "On").length;
  const replyTodo = businesses.filter((b) => replyStatuses[b.id] && replyStatuses[b.id] !== "On" && replyStatuses[b.id] !== "Off");

  return (
    <>
      <PageHead title="Overview" sub="What needs the team today." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile label="New sign-ups" value={newSignups.length} sub="Waiting for a call" icon={Inbox} tone={newSignups.length ? "brand" : "plain"} href="/admin/leads" />
        <Tile label="Paid-up clients" value={live} sub={`${liveQr} live QR · ${repliesOn} auto-replying · ${businesses.length} in all`} icon={Store} tone="good" href="/admin/clients" />
        <Tile label="Need renewal or payment" value={attention.length} sub="Expiring, expired or unpaid" icon={AlarmClock} tone={attention.length ? "warn" : "plain"} href="/admin/clients" />
        <Tile label="Collected this month" value={inr(collected)} sub={payers ? `From ${payers} active client${payers === 1 ? "" : "s"}` : "From active clients"} icon={IndianRupee} />
        <Tile label="New enquiries" value={newEnquiries} sub="From website forms" icon={MessageSquareText} tone={newEnquiries ? "brand" : "plain"} href="/admin/leads" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="New sign-ups" count={newSignups.length} actions={<Link href="/admin/leads" className="text-xs font-semibold text-accent-dim hover:underline">All leads</Link>}>
          {newSignups.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500">No new sign-ups.</p>
          ) : (
            <table className={TABLE}>
              <thead><tr><th className={TH}>Business</th><th className={TH}>Service and plan</th><th className={TH}>Received</th></tr></thead>
              <tbody>
                {newSignups.slice(0, 6).map((s) => (
                  <tr key={s.id} className={TR}>
                    <td className={TD}>
                      <div className="font-semibold text-slate-900">{s.businessName}</div>
                      <div className="text-xs text-slate-500">{s.contactName} · <a href={`tel:${s.phone}`} className="text-accent-dim">{s.phone}</a></div>
                    </td>
                    <td className={TD}>{OFFERING_SHORT[s.offering ?? "qr"]}<div className="text-xs text-slate-500">{planName(s.planId)}</div></td>
                    <td className={`${TD} whitespace-nowrap text-slate-500`}>{fmtDate(s.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title="Renewals and unpaid" count={attention.length} actions={<Link href="/admin/clients" className="text-xs font-semibold text-accent-dim hover:underline">All clients</Link>}>
          {attention.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500">Every client is paid up.</p>
          ) : (
            <table className={TABLE}>
              <thead><tr><th className={TH}>Client</th><th className={TH}>Status</th><th className={TH}>Paid until</th></tr></thead>
              <tbody>
                {attention.slice(0, 6).map(({ b, s }) => (
                  <tr key={b.id} className={TR}>
                    <td className={TD}>
                      <Link href={`/admin/clients/${b.id}/payments`} className="font-semibold text-slate-900 hover:text-accent-dim hover:underline">{b.name}</Link>
                      <div className="text-xs text-slate-500">{b.phone || b.city}</div>
                    </td>
                    <td className={TD}><Pill tone={s === "Expiring" ? "warn" : "bad"}>{s}</Pill></td>
                    <td className={`${TD} whitespace-nowrap text-slate-500`}>{fmtDate(b.paidUntil)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>

      {replyTodo.length > 0 && (
        <div className="mt-4">
          <Panel title="Google replies to finish" count={replyTodo.length} actions={<Link href="/admin/clients" className="text-xs font-semibold text-accent-dim hover:underline">All clients</Link>}>
            <table className={TABLE}>
              <thead><tr><th className={TH}>Client</th><th className={TH}>Services</th><th className={TH}>Replies</th></tr></thead>
              <tbody>
                {replyTodo.slice(0, 8).map((b) => (
                  <tr key={b.id} className={TR}>
                    <td className={TD}><Link href={`/admin/clients/${b.id}/replies`} className="font-semibold text-slate-900 hover:text-accent-dim hover:underline">{b.name}</Link><div className="text-xs text-slate-500">{b.phone || b.city}</div></td>
                    <td className={`${TD} whitespace-nowrap`}>{serviceNames(b.sold)}</td>
                    <td className={TD}><Pill tone={REPLY_STATUS_TONE[replyStatuses[b.id]]}>{replyStatuses[b.id]}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </div>
      )}
    </>
  );
}
