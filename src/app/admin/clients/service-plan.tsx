"use client";

import { useState } from "react";
import { FIELD, LABEL } from "@/lib/reviews/look";
import {
  CLIENT_OFFERINGS,
  OFFERING_BLURB,
  OFFERING_SHORT,
  hasReviewQr,
  hasReviewReplies,
  inr,
  slugify,
  type ClientOffering,
  type Plan,
  type ReviewBusiness,
} from "@/lib/reviews/types";
import { Dialog, DialogButtons, Problem, fmtDate, useAction } from "../ui";

/** Plans an admin can put a client of this service on: live plans, plus the one they are on now. */
export const plansFor = (plans: Plan[], offering: ClientOffering, currentPlanId = "") =>
  plans.filter((p) => p.offering === offering && (p.active || p.id === currentPlanId)).sort((a, b) => a.priceInr - b.priceInr);

const planText = (p: Plan) => `${p.name} · ${inr(p.priceInr)} for ${p.months} month${p.months > 1 ? "s" : ""}${p.active ? "" : " (hidden)"}`;

/** Service cards with the plans of the chosen service under them. Picking a service clears a plan of another service. */
export function ServicePlanPicker({
  offering,
  planId,
  plans,
  currentPlanId,
  onChange,
}: {
  offering: ClientOffering;
  planId: string;
  plans: Plan[];
  currentPlanId?: string;
  onChange: (v: { offering: ClientOffering; planId: string }) => void;
}) {
  const list = plansFor(plans, offering, currentPlanId);
  return (
    <div>
      <span className={LABEL}>Service</span>
      <div role="radiogroup" aria-label="Service" className="grid gap-2 sm:grid-cols-3">
        {CLIENT_OFFERINGS.map((o) => {
          const on = o === offering;
          const count = plansFor(plans, o, currentPlanId).length;
          return (
            <button
              type="button"
              role="radio"
              aria-checked={on}
              key={o}
              onClick={() => {
                if (on) return;
                const options = plansFor(plans, o, currentPlanId);
                onChange({ offering: o, planId: options.some((p) => p.id === planId) ? planId : options.length === 1 ? options[0].id : "" });
              }}
              className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${on ? "border-accent bg-sky-50 ring-2 ring-sky-100" : "border-slate-200 bg-white hover:border-slate-300"}`}
            >
              <span className={`block text-sm font-semibold ${on ? "text-accent-dim" : "text-slate-900"}`}>{OFFERING_SHORT[o]}</span>
              <span className="mt-0.5 block text-xs text-slate-500">{count ? `${count} plan${count > 1 ? "s" : ""}` : "No plans yet"}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs text-slate-500">{OFFERING_BLURB[offering]}</p>
      <label className={`${LABEL} mt-3`} htmlFor="sp-plan">Plan</label>
      <select id="sp-plan" value={planId} onChange={(e) => onChange({ offering, planId: e.target.value })} className={FIELD}>
        <option value="">No plan yet</option>
        {list.map((p) => <option key={p.id} value={p.id}>{planText(p)}</option>)}
      </select>
      {list.length === 0 && (
        <p className="mt-1 text-xs text-amber-700">
          No {OFFERING_SHORT[offering]} plans yet. Add them in{" "}
          <a href="/admin/plans" className="font-semibold underline">Plans</a>, or save without a plan for now.
        </p>
      )}
    </div>
  );
}

/** What changes for the client when their service changes, said before saving. */
function effects(b: ReviewBusiness, next: ClientOffering) {
  const lines: string[] = [];
  const had = { qr: hasReviewQr(b), replies: hasReviewReplies(b) };
  const will = { qr: hasReviewQr({ offering: next }), replies: hasReviewReplies({ offering: next }) };
  if (!had.qr && will.qr) lines.push("The review QR page is made. It goes live while the client is paid up; download the poster from the Review QR tab.");
  if (had.qr && !will.qr) lines.push("The QR page stops. Printed QR codes keep working: they open Google's review form directly, without suggestions.");
  if (!had.replies && will.replies) lines.push("Auto-replies need setting up: open the Auto-replies tab next and send the client the Google connect link.");
  if (had.replies && !will.replies) lines.push("Auto-replies stop and the client's Google connection is removed. Their reply wording is kept in case they come back.");
  return lines;
}

/** Change what a client gets. The plan decides the service, so both change together. */
export function ServicePlanDialog({ b, plans, onClose }: { b: ReviewBusiness; plans: Plan[]; onClose: () => void }) {
  const currentOffering = b.offering ?? "qr";
  const [v, setV] = useState({ offering: currentOffering, planId: b.planId });
  const [glink, setGlink] = useState("");
  const [linkNote, setLinkNote] = useState("");
  const { run, busy, error } = useAction();

  const serviceChanged = v.offering !== currentOffering;
  const changed = serviceChanged || v.planId !== b.planId;
  const needsLink = hasReviewQr(v) && !hasReviewQr(b) && !b.placeId && !b.reviewUrl;
  const plan = plans.find((p) => p.id === v.planId);
  const oldPlan = plans.find((p) => p.id === b.planId);
  const lines = effects(b, v.offering);
  if (changed && b.paidUntil) {
    const stays = `Paid until ${fmtDate(b.paidUntil)} stays the same.`;
    const price = plan && oldPlan ? `${inr(oldPlan.priceInr)} → ${inr(plan.priceInr)}` : "";
    if (plan && oldPlan && plan.priceInr > oldPlan.priceInr) lines.push(`${stays} The new plan costs more (${price}): settle the difference with the client. Record payment is for renewals; it adds months.`);
    else if (plan && oldPlan && plan.priceInr < oldPlan.priceInr) lines.push(`${stays} The new plan costs less (${price}). Nothing is refunded automatically.`);
    else lines.push(stays);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const patch: Record<string, string> = { offering: v.offering, planId: v.planId };
    // Replies-only clients have a hidden placeholder link; adding the QR names it after the business.
    if (hasReviewQr(v) && b.slug.startsWith("client-")) patch.slug = slugify(b.name);
    if (needsLink) {
      setLinkNote("Checking link…");
      const res = await fetch("/api/admin/google-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ link: glink.trim() }) }).catch(() => null);
      const data = res ? await res.json().catch(() => ({})) : {};
      if (!res?.ok) return setLinkNote(data.error || "Couldn't read that link.");
      setLinkNote(data.name ? `✓ Found: ${data.name}` : "✓ Google listing found");
      patch.placeId = data.placeId ?? "";
      patch.reviewUrl = data.reviewUrl ?? "";
    }
    if (await run(`/api/admin/businesses/${b.id}`, "PATCH", patch)) onClose();
  }

  return (
    <Dialog
      title={`Service and plan for ${b.name}`}
      onClose={onClose}
      onSubmit={save}
      footer={<DialogButtons onClose={onClose} busy={busy} disabled={!changed || (needsLink && !glink.trim())} label="Save change" />}
    >
      <ServicePlanPicker offering={v.offering} planId={v.planId} plans={plans} currentPlanId={b.planId} onChange={setV} />
      {needsLink && (
        <div className="mt-4">
          <label className={LABEL} htmlFor="sp-glink">Google Maps link of the business</label>
          <input id="sp-glink" required value={glink} onChange={(e) => { setGlink(e.target.value); setLinkNote(""); }} className={FIELD} placeholder="Paste any Google Maps link or review link" />
          <p className={`mt-1 text-xs ${linkNote.startsWith("✓") ? "font-medium text-[#3a6729]" : linkNote && linkNote !== "Checking link…" ? "font-medium text-rose-700" : "text-slate-500"}`}>
            {linkNote || "The QR sends customers to this listing. Open it on Google Maps, tap Share, copy the link."}
          </p>
        </div>
      )}
      {changed && lines.length > 0 && (
        <div className="mt-4 rounded-xl bg-amber-50 px-3.5 py-3 text-[13px] text-amber-900 ring-1 ring-amber-200">
          <p className="font-semibold">After saving</p>
          <ul className="mt-1 list-disc space-y-1 pl-4">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
        </div>
      )}
      <Problem message={error} />
    </Dialog>
  );
}
