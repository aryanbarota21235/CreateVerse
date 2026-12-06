import type { ReactNode } from "react";
import Link from "next/link";
import { CARD, PLAIN } from "@/lib/reviews/look";
import { hasReviewQr, inr, subscriptionOf, type Plan, type ReviewBusiness, type ReviewStats, type Subscription } from "@/lib/reviews/types";
import type { ReplyStatus } from "@/lib/reviews/replies-types";
import { fmtDate, type Tone } from "../kit";

/* Pieces shared by the client page's tabs. No hooks, so server pages can use them too. */

export const NO_STATS: ReviewStats = { scans: 0, copied: 0, byRating: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
export const SUB_TONE: Record<Subscription, Tone> = { Active: "good", Expiring: "warn", Expired: "bad", Unpaid: "bad", Paused: "plain" };
export const SUB_WORD: Record<Subscription, string> = { Active: "Live", Expiring: "Renew soon", Expired: "Expired", Unpaid: "Not paid", Paused: "Paused" };

/** The payment word for a client: "Live" is about the QR page, so clients without a QR read "Paid". */
export function subWord(b: Pick<ReviewBusiness, "sold" | "active" | "paidUntil">) {
  const sub = subscriptionOf(b);
  return hasReviewQr(b) || sub !== "Active" ? SUB_WORD[sub] : "Paid";
}

export const REPLY_NEXT: Record<ReplyStatus, string> = {
  "Connect Google": "Next: send the client a link to connect their Google account (Overview → Google connection).",
  "Choose location": "Next: choose the client’s Google Maps listing (Overview → Google connection).",
  "Approval needed": "Next: get the client’s OK for all star ratings and turn it on again.",
  Off: "Set up and saved, but switched off.",
  "Not paid": "Turned on, but paused: record a payment to start replies.",
  "Check failed": "The last check failed. The reason is shown in Settings.",
  On: "New Google reviews get a reply every day at about 10 a.m.",
};

export const OUTLINE = `${PLAIN} ring-1 ring-slate-200`;
export const clientPath = (id: string, tab = "") => `/admin/clients/${id}${tab ? `/${tab}` : ""}`;
export const planLine = (plan?: Plan) => (plan ? `${plan.name}, ${inr(plan.priceInr)} for ${plan.months} month${plan.months > 1 ? "s" : ""}` : "No plan chosen");

type Icon = React.ComponentType<{ size?: number; strokeWidth?: number }>;

export function IconTile({ icon: Icon }: { icon: Icon }) {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-accent-dim">
      <Icon size={20} strokeWidth={1.8} />
    </span>
  );
}

/** The band at the top of a service tab: the service, its state, its plan and until when it is paid. */
export function ServiceStrip({ icon, title, status, b, plan, children }: { icon: Icon; title: string; status: ReactNode; b: ReviewBusiness; plan?: Plan; children?: ReactNode }) {
  return (
    <section className={`${CARD} flex flex-wrap items-center gap-3 px-5 py-4`}>
      <IconTile icon={icon} />
      <div className="min-w-0 flex-1 basis-64">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[17px] font-semibold tracking-tight text-[#102A43]">{title}</h2>
          {status}
        </div>
        <p className="mt-0.5 text-[13px] text-slate-500">
          {planLine(plan)} · {b.paidUntil ? `paid until ${fmtDate(b.paidUntil)}` : "no payment recorded"}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {children}
        <Link href={clientPath(b.id, "payments")} className={OUTLINE}>Payments</Link>
      </div>
    </section>
  );
}

/** Shown when a service tab is opened for a client who has not taken that service. */
export function ServiceNotTaken({ id, service }: { id: string; service: string }) {
  return (
    <section className={`${CARD} px-6 py-10 text-center`}>
      <p className="font-semibold text-[#102A43]">This client has not taken {service}.</p>
      <p className="mt-1 text-sm text-slate-500">Add it from Payments, under “Change services or plan”.</p>
      <Link href={clientPath(id, "payments")} className={`${OUTLINE} mt-4`}>Open Payments</Link>
    </section>
  );
}
