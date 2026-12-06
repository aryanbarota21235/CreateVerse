"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Link2 } from "lucide-react";
import { CARD } from "@/lib/reviews/look";
import type { ReviewBusiness } from "@/lib/reviews/types";
import { Pill } from "../ui";
import { IconTile, OUTLINE, clientPath } from "./parts";
import ReplySettings from "./reply-settings";

/**
 * The client's one Google connection, on Overview: the Google account, the listing, and the website's Search Console.
 * Auto-replies, Google posts and Performance all use it, so it is set up here and not inside any one of them.
 */
export default function GoogleConnection({ b, connected, located, site }: { b: ReviewBusiness; connected: boolean; located: boolean; site: string | null }) {
  const ready = connected && located;
  const [open, setOpen] = useState(!ready);
  const router = useRouter();
  const rows: [string, boolean, string][] = [
    ["Google account", connected, connected ? "Connected" : "Not connected"],
    ["Listing", ready, !connected ? "Waiting for the Google account" : located ? "Chosen" : "Not chosen"],
    ["Website numbers (Search Console)", Boolean(site), site ? site.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "").replace(/\/$/, "") : site === "" ? "Connected: choose the website on Performance" : "Not connected"],
  ];
  return (
    <section className={`${CARD} p-5`}>
      <div className="flex flex-wrap items-center gap-3">
        <IconTile icon={Link2} />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-tight tracking-tight text-[#102A43]">Google connection</h2>
          <div className="mt-1"><Pill tone={ready ? "good" : "warn"}>{ready ? "Connected, listing chosen" : connected ? "Choose the listing" : "Not connected"}</Pill></div>
        </div>
        <button type="button" className={OUTLINE} aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? "Hide" : "Change"}</button>
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-3">
        {rows.map(([label, ok, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-slate-500">{label}</dt>
            <dd className={`font-semibold ${ok ? "text-emerald-700" : "text-amber-700"}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[13px] text-slate-500">
        One connection for Auto-replies, Google posts and Performance. The link asks Google for the listing and the website together, so one Allow covers both.
        {site === null && connected && <> Website numbers can also be added on their own from <Link href={clientPath(b.id, "performance")} className="font-semibold underline">Performance</Link>, without touching the listing.</>}
      </p>
      {open && <div className="mt-4"><ReplySettings business={b} connectionOnly onSaved={() => router.refresh()} /></div>}
    </section>
  );
}
