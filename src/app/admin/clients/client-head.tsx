"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, ChevronRight, ImagePlus, IndianRupee, LayoutDashboard, MessageSquareReply, QrCode, Share2, UserRound } from "lucide-react";
import { CARD, PRIMARY } from "@/lib/reviews/look";
import { REPLY_STATUS_TONE, type ReplyStatus } from "@/lib/reviews/replies-types";
import { hasPosts, hasReviewQr, hasReviewReplies, hasSocial, subscriptionOf, usesGoogle, type ReviewBusiness } from "@/lib/reviews/types";
import { Dot, Pill, fmtDate, type Tone } from "../kit";
import { SUB_TONE, clientPath, subWord } from "./parts";

type Tab = { href: string; label: string; icon: React.ComponentType<{ size?: number; strokeWidth?: number }>; dot?: { tone: Tone; label: string } };

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/** The top of every client page: who the client is, whether they are paid up, and one tab per service. */
export default function ClientHead({ b, replyStatus }: { b: ReviewBusiness; replyStatus?: ReplyStatus }) {
  const pathname = usePathname() ?? "";
  const sub = subscriptionOf(b);
  const tabs: Tab[] = [{ href: clientPath(b.id), label: "Overview", icon: LayoutDashboard }];
  if (hasReviewQr(b)) tabs.push({ href: clientPath(b.id, "qr"), label: "Review QR", icon: QrCode, dot: { tone: SUB_TONE[sub], label: subWord(b) } });
  if (hasReviewReplies(b)) {
    tabs.push({ href: clientPath(b.id, "replies"), label: "Auto-replies", icon: MessageSquareReply, dot: replyStatus && { tone: REPLY_STATUS_TONE[replyStatus], label: replyStatus } });
  }
  if (hasPosts(b)) tabs.push({ href: clientPath(b.id, "posts"), label: "Google posts", icon: ImagePlus });
  if (hasSocial(b)) tabs.push({ href: clientPath(b.id, "social"), label: "Instagram and Facebook", icon: Share2 });
  if (usesGoogle(b)) tabs.push({ href: clientPath(b.id, "performance"), label: "Performance", icon: BarChart3 });
  tabs.push({ href: clientPath(b.id, "payments"), label: "Payments", icon: IndianRupee }, { href: clientPath(b.id, "details"), label: "Details", icon: UserRound });
  const about = [[b.category, b.city].filter(Boolean).join(", "), b.contactName, b.phone].filter(Boolean);

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1 text-[13px] text-slate-500">
        <Link href="/admin/clients" className="font-medium text-accent-dim hover:underline">Clients</Link>
        <ChevronRight size={14} aria-hidden />
        <span className="truncate">{b.name}</span>
      </nav>
      <header className={`${CARD} overflow-hidden`}>
        <div className="flex flex-wrap items-center gap-4 px-5 pb-3.5 pt-5">
          <span aria-hidden className="flex size-[52px] shrink-0 items-center justify-center rounded-2xl bg-[#102A43] text-lg font-semibold text-white">{initials(b.name)}</span>
          <div className="min-w-0 flex-1 basis-64">
            <h1 className="text-2xl font-semibold leading-tight tracking-tight text-[#102A43]">{b.name}</h1>
            <p className="mt-0.5 text-[13px] text-slate-500">{about.join(" · ") || "No details yet"}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex flex-wrap items-center gap-2 text-[13px] text-slate-600">
              <Pill tone={SUB_TONE[sub]}>{subWord(b)}</Pill>
              {b.paidUntil ? `Paid until ${fmtDate(b.paidUntil)}` : "No payment recorded"}
            </p>
            <Link href={clientPath(b.id, "payments")} className={PRIMARY}><IndianRupee size={16} /> Record payment</Link>
          </div>
        </div>
        <nav aria-label="Client sections" className="flex gap-0.5 overflow-x-auto border-t border-[#102A43]/[0.06] px-2">
          {tabs.map((t) => {
            const on = pathname === t.href;
            return (
              <Link key={t.href} href={t.href} prefetch aria-current={on ? "page" : undefined}
                className={`flex h-12 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 text-sm transition-colors ${on ? "border-accent font-semibold text-accent-dim" : "border-transparent font-medium text-slate-600 hover:text-slate-900"}`}>
                <t.icon size={16} strokeWidth={1.8} />
                {t.label}
                {t.dot && <Dot tone={t.dot.tone} label={t.dot.label} />}
              </Link>
            );
          })}
        </nav>
      </header>
    </>
  );
}
