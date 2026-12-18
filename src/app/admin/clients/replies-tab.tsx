"use client";

import { useState } from "react";
import { MessageSquareReply } from "lucide-react";
import { CARD } from "@/lib/reviews/look";
import { REPLY_STATUS_TONE, type ReplyStatus } from "@/lib/reviews/replies-types";
import type { Plan, ReviewBusiness } from "@/lib/reviews/types";
import { Pill } from "../ui";
import { REPLY_NEXT, ServiceStrip } from "./parts";
import PostedReplies from "./posted-replies";
import ReplySettings from "./reply-settings";

type View = "posted" | "settings";

/** A client's Google auto-replies: the replies that went out, and the settings behind them. */
export default function RepliesTab({ b, plan, status, posted }: { b: ReviewBusiness; plan?: Plan; status?: ReplyStatus; posted: number }) {
  // Until replies are running, the setup steps are the thing to do; after that, the replies themselves.
  const [view, setView] = useState<View>(status === "On" ? "posted" : "settings");
  const views: [View, string][] = [["posted", `Replies posted (${posted})`], ["settings", "Settings"]];

  return (
    <>
      <ServiceStrip icon={MessageSquareReply} title="Auto-replies" status={status && <Pill tone={REPLY_STATUS_TONE[status]}>{status}</Pill>} b={b} plan={plan} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="tablist" aria-label="Auto-replies" className="flex gap-1 rounded-xl bg-white p-1 ring-1 ring-[#102A43]/[0.08]">
          {views.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={view === key} onClick={() => setView(key)}
              className={`h-9 rounded-lg px-3.5 text-sm font-semibold ${view === key ? "bg-[#102A43] text-white" : "text-slate-600 hover:bg-slate-100"}`}>
              {label}
            </button>
          ))}
        </div>
        {status && <p className="text-[13px] text-slate-500">{REPLY_NEXT[status]}</p>}
      </div>
      {view === "posted" ? <section className={`${CARD} p-5`}><PostedReplies business={b} canCheck={status === "On"} /></section> : <ReplySettings business={b} />}
    </>
  );
}
