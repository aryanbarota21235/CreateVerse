"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { CARD } from "@/lib/reviews/look";
import type { Plan, ReviewBusiness } from "@/lib/reviews/types";
import { Problem } from "../ui";
import BusinessDialog, { formFrom } from "./business-dialog";

/** The client's own details (name, contact, what reviews mention, Google listing), and the way to delete the client. */
export default function DetailsTab({ b, plans }: { b: ReviewBusiness; plans: Plan[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (!confirm(`Delete ${b.name}? Its services stop. Payments stay on record.`)) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/admin/businesses/${b.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      setBusy(false);
      return setError(res ? String((await res.json().catch(() => ({}))).error || "Could not delete this client.") : "Network problem. Try again.");
    }
    // Leave first, then reload the list: this page no longer exists.
    router.replace("/admin/clients");
    router.refresh();
  }

  return (
    <>
      <BusinessDialog inline title={`Details of ${b.name}`} initial={formFrom(b)} plans={plans} url={`/api/admin/businesses/${b.id}`} method="PATCH" submitLabel="Save changes" slugLocked={b.slug} onClose={() => {}} />
      <section className={`${CARD} flex flex-wrap items-center gap-3 px-5 py-4`}>
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-base font-semibold tracking-tight text-[#102A43]">Delete this client</h2>
          <p className="mt-0.5 text-[13px] text-slate-500">The QR page, replies and posts stop, and their records are removed. Payments stay on record.</p>
        </div>
        <button type="button" onClick={remove} disabled={busy} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-50">
          <Trash2 size={15} /> {busy ? "Deleting…" : "Delete client"}
        </button>
        {error && <div className="basis-full"><Problem message={error} /></div>}
      </section>
    </>
  );
}
