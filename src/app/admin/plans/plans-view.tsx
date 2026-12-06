"use client";

import { useState } from "react";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { FIELD, LABEL, PRIMARY } from "@/lib/reviews/look";
import { SERVICES, SERVICE_NAME, cleanServices, inr, sameServices, serviceNames, type Plan, type Service } from "@/lib/reviews/types";

/** The mixes always listed, even with no plans yet; any other mix shows once it has a plan. */
const USUAL_MIXES: Service[][] = [["qr"], ["replies"], ["posts"], ["social"], ["qr", "replies"]];
import { Dialog, DialogButtons, Empty, PageHead, Panel, Problem, Status, TABLE, TD, TH, TR, useAction } from "../ui";

export default function PlansView({ plans, used }: { plans: Plan[]; used: Record<string, number> }) {
  const [editing, setEditing] = useState<Plan | Service[] | null>(null);
  const { run } = useAction();

  async function remove(p: Plan) {
    if (used[p.id]) return alert(`${used[p.id]} client(s) are on ${p.name}. Hide it instead of deleting.`);
    if (confirm(`Delete the ${p.name} plan?`)) await run(`/api/admin/plans/${p.id}`, "DELETE");
  }

  const mixes = [...USUAL_MIXES];
  for (const p of plans) if (!mixes.some((m) => sameServices(m, p.services))) mixes.push(cleanServices(p.services));

  return (
    <>
      <PageHead
        title="Plans and services"
        sub="A plan is a price for one service, or for several sold together. Plans marked live show on the website. Google posts appear there once a plan that includes them is live."
        actions={<button onClick={() => setEditing(["qr"])} className={PRIMARY}><Plus size={16} /> Add plan</button>}
      />
      <div className="space-y-4">
        {mixes.map((mix) => {
          const list = plans.filter((p) => sameServices(p.services, mix));
          const title = serviceNames(mix);
          return (
            <Panel key={mix.join()} title={`${title} plans`} count={list.length}
              actions={<button onClick={() => setEditing(mix)} className="text-xs font-semibold text-accent-dim hover:underline">Add {title} plan</button>}>
              <p className="px-5 pb-3 pt-1 text-xs text-slate-500">{mix.length > 1 ? `One price for ${title} together.` : `For clients who take only ${title}.`}</p>
              {list.length === 0 ? (
                <Empty icon={Tags} title={`No ${title} plans yet`} sub={mix.includes("social") ? "Instagram and Facebook is sold from the admin only, not on the website. Add a plan to pick it for clients, or record payments with a typed amount." : "Until you add one, this option has no price on the website. You can still record payments with a typed amount."} action={<button onClick={() => setEditing(mix)} className={PRIMARY}><Plus size={16} /> Add plan</button>} />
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
                          <td className={TD}>{!p.active ? <Status>Hidden</Status> : p.services.includes("social") ? <Status>Admin only</Status> : <Status tone="good">Live</Status>}</td>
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
      {editing && <PlanDialog plan={Array.isArray(editing) ? null : editing} services={Array.isArray(editing) ? editing : editing.services} used={Array.isArray(editing) ? 0 : used[editing.id] ?? 0} onClose={() => setEditing(null)} />}
    </>
  );
}

const FEATURE_EXAMPLE: Record<Service, string> = {
  qr: "1 review QR code\nPrinted counter poster\nReview suggestions in English, Hinglish or Hindi",
  replies: "A reply to every new Google review\nReplies in your language\nYou approve the wording first",
  posts: "8 Google posts a month\nPhoto and text made by our team\nPosted on schedule",
  social: "8 posts a month on Instagram and Facebook\nPhoto and caption made by our team\nPosted on schedule",
};

function PlanDialog({ plan, services, used, onClose }: { plan: Plan | null; services: Service[]; used: number; onClose: () => void }) {
  const [f, setF] = useState({
    services,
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
          <span className={LABEL}>What the client gets</span>
          <div role="group" aria-label="What the client gets" className="flex flex-wrap gap-x-5 gap-y-2">
            {SERVICES.map((s) => (
              <label key={s} className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" disabled={used > 0} checked={f.services.includes(s)} className="size-4 accent-[#0284C7]"
                  onChange={(e) => {
                    const next = cleanServices(e.target.checked ? [...f.services, s] : f.services.filter((x) => x !== s));
                    if (next.length) setF({ ...f, services: next });
                  }} />
                {SERVICE_NAME[s]}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {used > 0 ? `${used} client(s) are on this plan, so its services can't change. Add a new plan instead.`
              : "Tick more than one to sell them together at one price."}
          </p>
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
          <textarea id="p-feat" rows={5} value={f.features} onChange={(e) => setF({ ...f, features: e.target.value })} className={`${FIELD} resize-none`} placeholder={f.services.map((s) => FEATURE_EXAMPLE[s]).join("\n")} />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
          <input type="checkbox" checked={f.popular} onChange={(e) => setF({ ...f, popular: e.target.checked })} className="size-4 accent-[#0284C7]" />
          Mark as most popular (highlighted on the website for this service)
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
          <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} className="size-4 accent-[#0284C7]" />
          Show this plan on the public sign-up form
        </label>
        {f.services.includes("social") && f.active && (
          <p className="-mt-2 text-xs text-slate-500 sm:col-span-2">
            Instagram and Facebook is not sold on the website yet, so this plan stays off the website. Ticked, it can be picked for clients here in the admin.
          </p>
        )}
        {f.services.includes("posts") && !f.services.includes("social") && f.active && (
          <p className="-mt-2 text-xs text-amber-700 sm:col-span-2">
            A live plan with Google posts puts Google posts on the website: its service card, its prices and the choice on the sign-up form. Untick to keep it off the website for now.
          </p>
        )}
      </div>
      <Problem message={error} />
    </Dialog>
  );
}
