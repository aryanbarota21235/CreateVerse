"use client";

import { useState } from "react";
import { Copy, Link2 } from "lucide-react";
import { FIELD, PLAIN, PRIMARY } from "@/lib/reviews/look";
import type { MetaState } from "@/lib/reviews/meta";
import type { ReviewBusiness } from "@/lib/reviews/types";
import { Pill, Problem, useAction } from "../ui";
import { OUTLINE } from "./parts";

const CARD = "space-y-3 rounded-2xl bg-white p-5 ring-1 ring-[#102A43]/[0.08]";

/**
 * The client's Facebook connection, for Instagram and Facebook posts. The client connects by a link:
 * they sign in with Facebook and pick their Page. Instagram comes with it when it is linked to that Page.
 */
export default function SocialConnection({ business, meta, onChanged }: { business: ReviewBusiness; meta: MetaState; onChanged: () => Promise<void> | void }) {
  const url = `/api/admin/businesses/${business.id}/social`;
  const { run, busy, error } = useAction();
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const [pageId, setPageId] = useState(meta.page?.id ?? meta.pages[0]?.id ?? "");

  async function makeLink() {
    setCopied(false);
    const result = await run(url, "POST");
    if (typeof result?.url === "string") setLink(result.url);
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  async function usePage() {
    if (await run(url, "PATCH", { pageId })) {
      setOpen(false);
      await onChanged();
    }
  }
  async function disconnect() {
    if (!confirm(`Remove ${business.name}'s Facebook connection? Posts stop going out until they connect again.`)) return;
    if (await run(url, "DELETE")) {
      setLink("");
      setOpen(false);
      await onChanged();
    }
  }

  const state = !meta.configured ? "Not set up on the server" : meta.expired ? "Sign-in expired" : meta.ready ? "Connected" : meta.connected ? "Choose the Page" : "Not connected";
  const showLinkMaker = meta.configured && (!meta.connected || meta.expired || open);
  const showPicker = meta.connected && meta.pages.length > 1 && (!meta.page || open);

  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 flex-1 text-base font-semibold tracking-tight text-[#102A43]">Facebook and Instagram connection</h2>
        <Pill tone={meta.ready ? "good" : meta.expired ? "bad" : "warn"}>{state}</Pill>
        {meta.connected && <button type="button" className={OUTLINE} aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? "Hide" : "Change"}</button>}
      </div>

      {!meta.configured && (
        <p className="text-sm text-slate-600">
          This needs a Meta app. Add {meta.missing.join(", ")} on the server (Vercel), then come back. You can prepare posts meanwhile.
        </p>
      )}

      {meta.page && (
        <dl className="space-y-1 text-sm">
          <div className="flex gap-2"><dt className="w-24 shrink-0 text-slate-500">Facebook Page</dt><dd className="min-w-0 break-words font-medium text-slate-800">{meta.page.name}</dd></div>
          <div className="flex gap-2"><dt className="w-24 shrink-0 text-slate-500">Instagram</dt><dd className="min-w-0 break-words font-medium text-slate-800">{meta.page.igId ? (meta.page.igUsername ? `@${meta.page.igUsername}` : "Linked") : "Not linked to this Page"}</dd></div>
        </dl>
      )}
      {meta.page && !meta.page.igId && (
        <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          Posts go to Facebook only. For Instagram too, the client makes their Instagram a business account, links it to this Page, and connects again with a new link.
        </p>
      )}

      {showPicker && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <label htmlFor="social-page" className="mb-1 block text-xs font-semibold text-slate-600">The client allowed {meta.pages.length} Pages. Posts go to</label>
            <select id="social-page" className={FIELD} value={pageId} onChange={(e) => setPageId(e.target.value)}>
              {meta.pages.map((p) => <option key={p.id} value={p.id}>{p.name}{p.igUsername ? ` (Instagram @${p.igUsername})` : p.igId ? " (with Instagram)" : " (no Instagram)"}</option>)}
            </select>
          </div>
          <button type="button" className={PRIMARY} disabled={busy || !pageId} onClick={usePage}>Use this Page</button>
        </div>
      )}

      {showLinkMaker && (
        <div className="space-y-2">
          {meta.expired && <p className="rounded-xl bg-rose-50 px-3.5 py-3 text-sm text-rose-900 ring-1 ring-rose-200">Facebook no longer accepts this client's sign-in (they may have changed their password or removed our access). Posts wait until they connect again with a new link.</p>}
          {!meta.connected && <p className="text-sm text-slate-600">Send the client a connect link. They sign in with Facebook and pick their Page; Instagram comes with it when their Instagram business account is linked to that Page. You can prepare posts meanwhile.</p>}
          {link ? (
            <>
              <div className="flex flex-wrap gap-2">
                <input aria-label="Connect link" readOnly className={`${FIELD} min-w-48 flex-1`} value={link} onFocus={(e) => e.target.select()} />
                <button type="button" className={PRIMARY} onClick={copyLink}><Copy size={15} /> {copied ? "Copied" : "Copy link"}</button>
              </div>
              <p className="text-xs text-slate-500">Works once, for 24 hours. Send it to the client on WhatsApp. After they finish, reload this page.</p>
            </>
          ) : (
            <button type="button" className={meta.connected && !meta.expired ? OUTLINE : PRIMARY} disabled={busy} onClick={makeLink}><Link2 size={15} /> {meta.connected ? "Make a new connect link" : "Make connect link"}</button>
          )}
        </div>
      )}

      {meta.connected && open && (
        <button type="button" className={`${PLAIN} text-rose-700 hover:bg-rose-50`} disabled={busy} onClick={disconnect}>Remove the connection</button>
      )}
      <Problem message={error || undefined} />
    </section>
  );
}
