"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Plus, QrCode, Send, Star, Store } from "lucide-react";
import { PRIMARY } from "@/lib/reviews/look";
import { OFFERING_SHORT, hasReviewQr, subscriptionOf, todayIST, type Plan, type ReviewBusiness, type ReviewStats } from "@/lib/reviews/types";
import { REPLY_STATUS_TONE as REPLY_TONE, type ReplyStatus } from "@/lib/reviews/replies-types";
import { Empty, PageHead, Panel, Pill, Status, TABLE, TD, TH, TR, Tile, fmtDate } from "../ui";
import BusinessDialog, { formFrom } from "./business-dialog";
import { NO_STATS, SUB_TONE, clientPath, subWord } from "./parts";

export default function ClientsView({
  businesses,
  replyStatuses,
  stats,
  plans,
  aiProviders,
  storage,
}: {
  businesses: ReviewBusiness[];
  replyStatuses: Record<string, ReplyStatus>;
  stats: Record<string, ReviewStats>;
  plans: Plan[];
  aiProviders: string[];
  storage: string;
}) {
  const [adding, setAdding] = useState(false);
  const router = useRouter();
  const today = todayIST();

  const rated = Object.values(stats).reduce((n, s) => n + s.scans, 0);
  const sent = Object.values(stats).reduce((n, s) => n + s.copied, 0);
  const live = businesses.filter((b) => hasReviewQr(b) && ["Active", "Expiring"].includes(subscriptionOf(b, today))).length;

  return (
    <>
      <PageHead
        title="Clients"
        sub="Open a client to work on everything they have: QR, replies, posts, payments and details."
        actions={
          <button onClick={() => setAdding(true)} className={PRIMARY}>
            <Plus size={16} /> Add client
          </button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <Tile label="Live QR codes" value={live} sub={`${businesses.length} clients in all`} icon={Store} tone="good" />
        <Tile label="Customers who rated" value={rated} icon={Star} />
        <Tile label="Sent to Google" value={sent} sub={rated ? `${Math.round((sent / rated) * 100)}% of ratings` : undefined} icon={Send} tone="brand" />
      </div>

      <Panel title="All clients" count={businesses.length} className="mt-4">
        {businesses.length === 0 ? (
          <Empty
            icon={QrCode}
            title="No clients yet"
            sub="Add a client, or turn a new sign-up into one."
            action={
              <button onClick={() => setAdding(true)} className={PRIMARY}>
                <Plus size={16} /> Add client
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Client</th>
                  <th className={TH}>Services</th>
                  <th className={TH}>Plan</th>
                  <th className={TH}>Status</th>
                  <th className={`${TH} text-right`}>Rated</th>
                  <th className={`${TH} text-right`}>Sent to Google</th>
                  <th className={TH}><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {businesses.map((b) => {
                  const sub = subscriptionOf(b, today);
                  const s = stats[b.id] ?? NO_STATS;
                  const plan = plans.find((p) => p.id === b.planId);
                  return (
                    <tr key={b.id} className={`${TR} cursor-pointer`} onClick={() => router.push(clientPath(b.id))}>
                      <td className={TD}>
                        <Link href={clientPath(b.id)} prefetch={false} onClick={(e) => e.stopPropagation()} className="font-semibold text-slate-900 hover:text-accent-dim hover:underline">{b.name}</Link>
                        <div className="whitespace-nowrap text-xs text-slate-500">
                          {b.category}
                          {b.city ? `, ${b.city}` : ""}
                        </div>
                      </td>
                      <td className={`${TD} whitespace-nowrap`}>
                        {OFFERING_SHORT[b.offering ?? "qr"]}
                        {replyStatuses[b.id] && <div className="mt-1"><Pill tone={REPLY_TONE[replyStatuses[b.id]]}>Replies: {replyStatuses[b.id]}</Pill></div>}
                      </td>
                      <td className={`${TD} whitespace-nowrap`}>{plan ? plan.name : <span className="text-slate-400">No plan</span>}</td>
                      <td className={TD}>
                        <Status tone={SUB_TONE[sub]}>{subWord(b)}</Status>
                        {b.paidUntil && <div className="mt-0.5 whitespace-nowrap text-xs text-slate-500">until {fmtDate(b.paidUntil)}</div>}
                      </td>
                      <td className={`${TD} text-right font-semibold text-slate-900`}>{hasReviewQr(b) ? s.scans : "—"}</td>
                      <td className={`${TD} text-right font-semibold text-slate-900`}>{hasReviewQr(b) ? s.copied : "—"}</td>
                      <td className={`${TD} text-right`}>
                        <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-accent-dim">
                          Open <ChevronRight size={14} />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <p className="mt-4 text-xs text-slate-400">
        Review writer: {aiProviders.length ? `${aiProviders.join(", then ")}, then built-in templates` : "built-in templates (no AI key set)"}. Storage: {storage}.
      </p>

      {adding && (
        <BusinessDialog
          title="Add a client"
          initial={formFrom({})}
          plans={plans}
          url="/api/admin/businesses"
          method="POST"
          submitLabel="Create client"
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}
