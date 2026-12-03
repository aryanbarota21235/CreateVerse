"use client";

import { useState } from "react";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { FIELD, LABEL, PRIMARY } from "@/lib/reviews/look";
import { CLIENT_OFFERINGS, OFFERING_BLURB, OFFERING_SHORT, inr, type ClientOffering, type Plan } from "@/lib/reviews/types";
import { Dialog, DialogButtons, Empty, PageHead, Panel, Problem, Status, TABLE, TD, TH, TR, useAction } from "../ui";

export default function PlansView({ plans, used }: { plans: Plan[]; used: Record<string, number> }) {
  const [editing, setEditing] = useState<Plan | ClientOffering | null>(null);
  const { run } = useAction();

  async function remove(p: Plan) {
    if (used[p.id]) return alert(`${used[p.id]} client(s) are on ${p.name}. Hide it instead of deleting.`);
    if (confirm(`Delete the ${p.name} plan?`)) await run(`/api/admin/plans/${p.id}`, "DELETE");
  }

  return (
    <>
      <PageHead
        title="Plans"
        sub="Each plan is for one service. A client's plan decides what they get. Plans marked live show on the website."
        actions={<button onClick={() => setEditing("both")} className={PRIMARY}><Plus size={16} /> Add plan</button>}
      />
      <div className="space-y-4">
        {CLIENT_OFFERINGS.map((offering) => {
          const list = plans.filter((p) => p.offering === offering);
          return (
            <Panel key={offering} title={`${OFFERING_SHORT[offering]} plans`} count={list.length}
              actions={<button onClick={() => setEditing(offering)} className="text-xs font-semibold text-accent-dim hover:underline">Add {OFFERING_SHORT[offering]} plan</button>}>
              <p className="px-5 pb-3 pt-1 text-xs text-slate-500">{OFFERING_BLURB[offering]}</p>
              {list.length === 0 ? (
                <Empty icon={Tags} title={`No ${OFFERING_SHORT[offering]} plans yet`} sub="Until you add one, this option is hidden on the website." action={<button onClick={() => setEditing(offering)} className={PRIMARY}><Plus size={16} /> Add plan</button>} />
              ) : (
                <div className="overflow-x-auto">
                  <table className={TABLE}>
                    <thead>
                      <tr>
                        <th className={TH}>Plan</th>
                        <th className={`${TH} text-right`}>Price</th>
                        <th className={`${TH} text-right`}>Months</th>
                        <th className={`${TH} text-right`}>Per month</th>
                        <th className={`${TH} text-right`}>Clients</th>
                        <th className={TH}>On website</th>
                        <th className={TH}><span className="sr-only">Actions</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((p) => (
                        <tr key={p.id} className={TR}>
                          <td className={TD}>
                            <div className="flex items-center gap-2 font-semibold text-slate-900">{p.name}{p.popular && <span className="rounded-full bg-amber-100 px-2 py-px text-[11px] font-semibold text-amber-800">Most popular</span>}</div>
                            <div className="max-w-md text-xs text-slate-500">{p.description}</div>
                          </td>
                          <td className={`${TD} text-right font-semibold text-slate-900`}>{inr(p.priceInr)}</td>
                          <td className={`${TD} text-right`}>{p.months}</td>
                          <td className={`${TD} text-right text-slate-500`}>{inr(Math.round(p.priceInr / p.months))}</td>
                          <td className={`${TD} text-right`}>{used[p.id] ?? 0}</td>
                          <td className={TD}>{p.active ? <Status tone="good">Live</Status> : <Status>Hidden</Status>}</td>
                          <td className={TD}>
                            <div className="flex justify-end gap-0.5">
                              <button onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`} className="flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Pencil size={16} /></button>
                              <button onClick={() => remove(p)} aria-label={`Delete ${p.name}`} className="flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700"><Trash2 size={16} /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          );
        })}
      </div>
      {editing && <PlanDialog plan={typeof editing === "string" ? null : editing} offering={typeof editing === "string" ? editing : editing.offering} used={typeof editing === "string" ? 0 : used[editing.id] ?? 0} onClose={() => setEditing(null)} />}
    </>
  );
}

const FEATURE_EXAMPLE: Record<ClientOffering, string> = {
  qr: "1 review QR code\nPrinted counter poster\nReview suggestions in English, Hinglish or Hindi\nMonthly rating report",
  replies: "A reply to every new Google review\nReplies in your language\nYou approve the wording first",
  both: "1 review QR code and printed poster\nA reply to every new Google review\nReviews and replies in your languages",
};

function PlanDialog({ plan, offering, used, onClose }: { plan: Plan | null; offering: ClientOffering; used: number; onClose: () => void }) {
  const [f, setF] = useState({
    offering,
    name: plan?.name ?? "",
    priceInr: plan ? String(plan.priceInr) : "",
    months: plan ? String(plan.months) : "12",
    description: plan?.description ?? "",
    features: (plan?.features ?? []).join("\n"),
    popular: plan?.popular ?? false,
    active: plan?.active ?? true,
  });
  const { run, busy, error } = useAction();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(plan ? `/api/admin/plans/${plan.id}` : "/api/admin/plans", plan ? "PATCH" : "POST", f);
    if (ok) onClose();
  }

  return (
    <Dialog title={plan ? `Edit ${plan.name}` : "Add a plan"} onClose={onClose} onSubmit={save} footer={<DialogButtons onClose={onClose} busy={busy} label={plan ? "Save plan" : "Add plan"} />}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={LABEL} htmlFor="p-offering">What the client gets</label>
          <select id="p-offering" value={f.offering} disabled={used > 0} onChange={(e) => setF({ ...f, offering: e.target.value as ClientOffering })} className={FIELD}>
            {CLIENT_OFFERINGS.map((o) => <option key={o} value={o}>{OFFERING_SHORT[o]}</option>)}
          </select>
          <p className="mt-1 text-xs text-slate-500">{used > 0 ? `${used} client(s) are on this plan, so its service can't change. Add a new plan instead.` : OFFERING_BLURB[f.offering]}</p>
        </div>
        <div className="sm:col-span-2">
          <label className={LABEL} htmlFor="p-name">Plan name</label>
          <input id="p-name" required autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={FIELD} placeholder="Yearly" />
        </div>
        <div>
          <label className={LABEL} htmlFor="p-price">Price (₹)</label>
          <input id="p-price" required inputMode="numeric" value={f.priceInr} onChange={(e) => setF({ ...f, priceInr: e.target.value.replace(/\D/g, "") })} className={FIELD} placeholder="9999" />
        </div>
        <div>
          <label className={LABEL} htmlFor="p-months">Covers (months)</label>
          <input id="p-months" required inputMode="numeric" value={f.months} onChange={(e) => setF({ ...f, months: e.target.value.replace(/\D/g, "") })} className={FIELD} />
        </div>
        <div className="sm:col-span-2">
          <label className={LABEL} htmlFor="p-desc">One-line summary</label>
          <input id="p-desc" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={FIELD} placeholder="For one shop or clinic" />
        </div>
        <div className="sm:col-span-2">
          <label className={LABEL} htmlFor="p-feat">What's included (one per line)</label>
          <textarea id="p-feat" rows={5} value={f.features} onChange={(e) => setF({ ...f, features: e.target.value })} className={`${FIELD} resize-none`} placeholder={FEATURE_EXAMPLE[f.offering]} />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
          <input type="checkbox" checked={f.popular} onChange={(e) => setF({ ...f, popular: e.target.checked })} className="size-4 accent-[#0284C7]" />
          Mark as most popular (highlighted on the website for this service)
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
          <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} className="size-4 accent-[#0284C7]" />
          Show this plan on the public sign-up form
        </label>
      </div>
      <Problem message={error} />
    </Dialog>
  );
}
