"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { FIELD, LABEL } from "@/lib/reviews/look";
import {
  SERVICES,
  SERVICE_BLURB,
  SERVICE_NAME,
  cleanServices,
  hasPosts,
  hasSocial,
  hasReviewQr,
  hasReviewReplies,
  inr,
  sameServices,
  serviceNames,
  slugify,
  usesGoogle,
  type Plan,
  type ReviewBusiness,
  type Service,
} from "@/lib/reviews/types";
import { Dialog, DialogButtons, Problem, fmtDate, useAction } from "../ui";

/** Plans an admin can put a client with these services on: live plans for exactly that mix, plus the one they are on now. */
export const plansFor = (plans: Plan[], sold: readonly Service[], currentPlanId = "") =>
  plans.filter((p) => sameServices(p.services, sold) && (p.active || p.id === currentPlanId)).sort((a, b) => a.priceInr - b.priceInr);

const planText = (p: Plan) => `${p.name} · ${inr(p.priceInr)} for ${p.months} month${p.months > 1 ? "s" : ""}${p.active ? "" : " (hidden)"}`;

/** Tick the services a client takes (any mix), then pick a plan priced for that mix. Changing the mix clears a plan for another mix. */
export function ServicePlanPicker({
  sold,
  planId,
  plans,
  currentPlanId,
  onChange,
}: {
  sold: Service[];
  planId: string;
  plans: Plan[];
  currentPlanId?: string;
  onChange: (v: { sold: Service[]; planId: string }) => void;
}) {
  const list = plansFor(plans, sold, currentPlanId);
  function toggle(s: Service) {
    const next = cleanServices(sold.includes(s) ? sold.filter((x) => x !== s) : [...sold, s]);
    if (!next.length) return; // a client always has at least one service
    const options = plansFor(plans, next, currentPlanId);
    onChange({ sold: next, planId: options.some((p) => p.id === planId) ? planId : options.length === 1 ? options[0].id : "" });
  }
  return (
    <div>
      <span className={LABEL}>Services</span>
      <div role="group" aria-label="Services" className="grid gap-2 sm:grid-cols-2">
        {SERVICES.map((s) => {
          const on = sold.includes(s);
          return (
            <button
              type="button"
              role="checkbox"
              aria-checked={on}
              key={s}
              onClick={() => toggle(s)}
              className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${on ? "border-accent bg-sky-50 ring-2 ring-sky-100" : "border-slate-200 bg-white hover:border-slate-300"}`}
            >
              <span aria-hidden="true" className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border ${on ? "border-accent bg-accent text-white" : "border-slate-300 bg-white"}`}>
                {on && <Check size={12} strokeWidth={3} />}
              </span>
              <span className="min-w-0">
                <span className={`block text-sm font-semibold ${on ? "text-accent-dim" : "text-slate-900"}`}>{SERVICE_NAME[s]}</span>
                <span className="mt-0.5 block text-xs leading-snug text-slate-500">{SERVICE_BLURB[s]}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs text-slate-500">Tick any mix. At least one stays ticked.</p>
      <label className={`${LABEL} mt-3`} htmlFor="sp-plan">Plan for {serviceNames(sold)}</label>
      <select id="sp-plan" value={planId} onChange={(e) => onChange({ sold, planId: e.target.value })} className={FIELD}>
        <option value="">No plan yet</option>
        {list.map((p) => <option key={p.id} value={p.id}>{planText(p)}</option>)}
      </select>
      {list.length === 0 && (
        <p className="mt-1 text-xs text-amber-700">
          No plan for {serviceNames(sold)} yet. Add one in{" "}
          <a href="/admin/plans" className="font-semibold underline">Plans</a>, or save without a plan and type the amount when you record a payment.
        </p>
      )}
    </div>
  );
}

/** What changes for the client when their services change, said before saving. */
function effects(b: ReviewBusiness, sold: Service[]) {
  const lines: string[] = [];
  const next = { sold };
  if (!hasReviewQr(b) && hasReviewQr(next)) lines.push("The review QR page is made. It goes live while the client is paid up; download the poster from the Review QR tab.");
  if (hasReviewQr(b) && !hasReviewQr(next)) lines.push("The QR page stops. Printed QR codes keep working: they open Google's review form directly, without suggestions.");
  if (!usesGoogle(b) && usesGoogle(next)) lines.push(`The client's Google account needs connecting: open the ${hasReviewReplies(next) ? "Auto-replies" : "Google posts"} tab next and send the client the Google connect link.`);
  if (!hasReviewReplies(b) && hasReviewReplies(next) && usesGoogle(b)) lines.push("Auto-replies need setting up: open the Auto-replies tab next, write the replies and turn them on. The Google connection is already there.");
  if (hasReviewReplies(b) && !hasReviewReplies(next)) lines.push(usesGoogle(next)
    ? "Auto-replies stop. The Google connection stays for Google posts, and the reply wording is kept in case they come back."
    : "Auto-replies stop and the client's Google connection is removed. Their reply wording is kept in case they come back.");
  if (!hasPosts(b) && hasPosts(next)) lines.push("The Google posts tab opens for this client. Posts go out while the client is paid up.");
  if (hasPosts(b) && !hasPosts(next)) lines.push(`Google posts stop. Posts still waiting are kept but do not go out${usesGoogle(next) ? "" : ", and the client's Google connection is removed"}.`);
  if (!hasSocial(b) && hasSocial(next)) lines.push("The Instagram and Facebook tab opens for this client. Open it next and send the client the connect link for their Facebook Page.");
  if (hasSocial(b) && !hasSocial(next)) lines.push("Instagram and Facebook posts stop, and the client's Facebook connection is removed. Posts still waiting are kept but do not go out.");
  return lines;
}

/** Change what a client gets. A plan is priced for a mix of services, so both change together. */
export function ServicePlanDialog({ b, plans, onClose }: { b: ReviewBusiness; plans: Plan[]; onClose: () => void }) {
  const [v, setV] = useState({ sold: b.sold, planId: b.planId });
  const [glink, setGlink] = useState("");
  const [linkNote, setLinkNote] = useState("");
  const { run, busy, error } = useAction();

  const changed = !sameServices(v.sold, b.sold) || v.planId !== b.planId;
  const needsLink = hasReviewQr(v) && !hasReviewQr(b) && !b.placeId && !b.reviewUrl;
  const plan = plans.find((p) => p.id === v.planId);
  const oldPlan = plans.find((p) => p.id === b.planId);
  const lines = effects(b, v.sold);
  if (changed && b.paidUntil) {
    const stays = `Paid until ${fmtDate(b.paidUntil)} stays the same.`;
    const price = plan && oldPlan ? `${inr(oldPlan.priceInr)} → ${inr(plan.priceInr)}` : "";
    if (plan && oldPlan && plan.priceInr > oldPlan.priceInr) lines.push(`${stays} The new plan costs more (${price}): settle the difference with the client. Record payment is for renewals; it adds months.`);
    else if (plan && oldPlan && plan.priceInr < oldPlan.priceInr) lines.push(`${stays} The new plan costs less (${price}). Nothing is refunded automatically.`);
    else lines.push(stays);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const patch: Record<string, string | Service[]> = { sold: v.sold, planId: v.planId };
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
      title={`Services and plan for ${b.name}`}
      onClose={onClose}
      onSubmit={save}
      footer={<DialogButtons onClose={onClose} busy={busy} disabled={!changed || (needsLink && !glink.trim())} label="Save change" />}
    >
      <ServicePlanPicker sold={v.sold} planId={v.planId} plans={plans} currentPlanId={b.planId} onChange={setV} />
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
