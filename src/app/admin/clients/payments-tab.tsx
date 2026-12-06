"use client";

import { useState } from "react";
import { IndianRupee } from "lucide-react";
import { CARD, FIELD, LABEL, PRIMARY } from "@/lib/reviews/look";
import { PAYMENT_METHODS, inr, paidPeriod, subscriptionOf, todayIST, type Payment, type Plan, type ReviewBusiness, sameServices, serviceNames } from "@/lib/reviews/types";
import { Empty, Panel, Pill, Problem, TABLE, TD, TH, TR, fmtDate, useAction } from "../ui";
import { OUTLINE, SUB_TONE, planLine, subWord } from "./parts";
import { ServicePlanDialog, plansFor } from "./service-plan";

/** What the client is on, every payment received, and the form that records a new one. */
export default function PaymentsTab({ b, plans: allPlans, payments }: { b: ReviewBusiness; plans: Plan[]; payments: Payment[] }) {
  const names = serviceNames(b.sold);
  // Only plans for what the client takes: the services themselves change from "Change services or plan".
  const plans = plansFor(allPlans, b.sold, b.planId);
  const plan = plans.find((p) => p.id === b.planId);
  const anyPlan = allPlans.find((p) => p.id === b.planId);
  const blank = (p?: Plan) => ({ amountInr: p ? String(p.priceInr) : "", months: p ? String(p.months) : "12", method: "UPI", paidOn: todayIST(), note: "" });
  const [f, setF] = useState(() => blank(plan));
  const [picked, setPicked] = useState(plan?.id ?? "");
  const [note, setNote] = useState("");
  const [changing, setChanging] = useState(false);
  const { run, busy, error } = useAction();
  const sub = subscriptionOf(b);
  // What this payment will cover, worked out the same way the server does it, from the date in the form.
  const months = Number(f.months);
  const period = f.paidOn && months >= 1 && months <= 60 ? paidPeriod(b.paidUntil, f.paidOn, months) : null;
  const total = payments.reduce((n, p) => n + p.amountInr, 0);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setNote("");
    const res = await run(`/api/admin/businesses/${b.id}/payments`, "POST", f);
    if (!res) return;
    const until = (res.business as ReviewBusiness | undefined)?.paidUntil;
    setNote(`Payment saved.${until ? ` Paid until ${fmtDate(until)}.` : ""}`);
    setF(blank(plan));
    setPicked(plan?.id ?? "");
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
      <div className="min-w-0 space-y-4">
        <section className={`${CARD} flex flex-wrap items-center gap-3 px-5 py-4`}>
          <div className="min-w-0 flex-1 basis-64">
            <h2 className="text-base font-semibold tracking-tight text-[#102A43]">Services and plan</h2>
            <p className="mt-1 text-sm text-slate-700"><span className="font-semibold text-[#102A43]">{names}</span> · {planLine(anyPlan)}</p>
            {anyPlan && !sameServices(anyPlan.services, b.sold) && <p className="mt-1 text-xs font-medium text-amber-700">This plan is for {serviceNames(anyPlan.services)}. Pick a matching plan.</p>}
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-slate-600">
              <Pill tone={SUB_TONE[sub]}>{subWord(b)}</Pill>
              {b.paidUntil ? `Paid until ${fmtDate(b.paidUntil)}` : "No payment recorded"}
            </p>
          </div>
          <button type="button" onClick={() => setChanging(true)} className={OUTLINE}>Change services or plan</button>
        </section>

        <Panel title="Payments received" count={payments.length} actions={payments.length > 0 && <span className="text-[13px] text-slate-500">{inr(total)} in all</span>}>
          {payments.length === 0 ? (
            <Empty icon={IndianRupee} title="No payments yet" sub="Record the first payment to start this client’s services." />
          ) : (
            <div className="overflow-x-auto">
              <table className={TABLE}>
                <thead>
                  <tr><th className={TH}>Paid on</th><th className={TH}>Amount</th><th className={TH}>Months</th><th className={TH}>Paid by</th><th className={TH}>Note</th></tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id} className={TR}>
                      <td className={`${TD} whitespace-nowrap`}>{fmtDate(p.paidOn)}</td>
                      <td className={`${TD} whitespace-nowrap font-semibold text-slate-900`}>{inr(p.amountInr)}</td>
                      <td className={TD}>{p.months}</td>
                      <td className={`${TD} whitespace-nowrap`}>{p.method}</td>
                      <td className={`${TD} text-slate-500`}>{p.note || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <form onSubmit={save} className={`${CARD} p-5`}>
        <h2 className="text-base font-semibold tracking-tight text-[#102A43]">Record a payment</h2>
        <p className="mt-2 rounded-xl bg-sky-50 px-3.5 py-2.5 text-[13px] text-sky-900 ring-1 ring-sky-100">
          {!period
            ? "Fill in the months and the date to see what this payment covers."
            : period.extends
              ? `Already paid until ${fmtDate(b.paidUntil)}. This adds ${months} month${months > 1 ? "s" : ""} after that: paid until ${fmtDate(period.until)}.`
              : `${names}: ${months} month${months > 1 ? "s" : ""} from ${fmtDate(period.from)}, so paid until ${fmtDate(period.until)}.${period.until < todayIST() ? " That date has already passed, so the client will still show as not paid." : ""}`}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-4">
          {plans.length > 0 && (
            <div className="col-span-2">
              <label className={LABEL} htmlFor="pay-plan">Plan</label>
              <select id="pay-plan" value={picked} className={FIELD}
                onChange={(e) => {
                  setPicked(e.target.value);
                  const p = plans.find((x) => x.id === e.target.value);
                  if (p) setF({ ...f, amountInr: String(p.priceInr), months: String(p.months) });
                }}>
                <option value="">Custom amount</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name}: {inr(p.priceInr)} for {p.months} month{p.months > 1 ? "s" : ""}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className={LABEL} htmlFor="pay-amt">Amount received (₹)</label>
            <input id="pay-amt" required inputMode="numeric" value={f.amountInr} onChange={(e) => setF({ ...f, amountInr: e.target.value.replace(/\D/g, "") })} className={FIELD} />
          </div>
          <div>
            <label className={LABEL} htmlFor="pay-months">Months</label>
            <input id="pay-months" required inputMode="numeric" value={f.months} onChange={(e) => setF({ ...f, months: e.target.value.replace(/\D/g, "") })} className={FIELD} />
          </div>
          <div>
            <label className={LABEL} htmlFor="pay-method">Paid by</label>
            <select id="pay-method" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} className={FIELD}>
              {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL} htmlFor="pay-on">Date paid</label>
            <input id="pay-on" type="date" required max={todayIST()} value={f.paidOn} onChange={(e) => setF({ ...f, paidOn: e.target.value })} className={FIELD} />
          </div>
          <div className="col-span-2">
            <label className={LABEL} htmlFor="pay-note">Note (optional)</label>
            <input id="pay-note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className={FIELD} placeholder="UPI reference, invoice number" />
          </div>
        </div>
        <Problem message={error} />
        <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
          {note && <p role="status" className="mr-auto text-sm font-medium text-[#3a6729]">{note}</p>}
          <button disabled={busy} className={PRIMARY}><IndianRupee size={16} /> {busy ? "Saving…" : "Save payment"}</button>
        </div>
      </form>

      {changing && <ServicePlanDialog b={b} plans={allPlans} onClose={() => setChanging(false)} />}
    </div>
  );
}
