"use client";

import { useEffect, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { FIELD, LABEL, PLAIN } from "@/lib/reviews/look";
import { REPLY_RATINGS, REPLY_TEMPLATE_LENGTH, type GoogleProfile, type ReplyMode, type ReplySettingsView } from "@/lib/reviews/replies-types";
import type { ReviewBusiness } from "@/lib/reviews/types";
import { Dialog, DialogButtons, Problem, useAction } from "../ui";

type Setup = { settings: ReplySettingsView; googleConfigured: boolean; clientConnectConfigured: boolean; clientConnected: boolean; aiConfigured: boolean };
type Rule = Pick<ReplySettingsView, "accountId" | "locationId" | "mode" | "templates" | "tone" | "enabled">;
const profileKey = (profile: Pick<GoogleProfile, "accountId" | "locationId">) => profile.locationId ? `${profile.accountId}:${profile.locationId}` : "";

export default function RepliesDialog({ business, onClose }: { business: ReviewBusiness; onClose: () => void }) {
  const url = `/api/admin/businesses/${business.id}/replies`;
  const [setup, setSetup] = useState<Setup | null>(null);
  const [draft, setDraft] = useState<Rule | null>(null);
  const [profiles, setProfiles] = useState<GoogleProfile[] | null>(null);
  const [readingProfiles, setReadingProfiles] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [note, setNote] = useState("");
  const [invite, setInvite] = useState("");
  const [reload, setReload] = useState(0);
  const { run, busy, error } = useAction();

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const response = await fetch(url, { signal: controller.signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load reply settings.");
      setSetup(data as Setup);
      setDraft(data.settings as ReplySettingsView);
    }
    load().catch((e: Error) => { if (!controller.signal.aborted) setLoadError(e.message); });
    return () => controller.abort();
  }, [url, reload]);

  function update(patch: Partial<Rule>) {
    setDraft((previous) => previous && { ...previous, ...patch });
    setConfirmed(false);
    setNote("");
  }

  async function loadProfiles() {
    setReadingProfiles(true);
    setLoadError("");
    try {
      const response = await fetch(`${url}/connection`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load Google profiles.");
      setProfiles(data.profiles as GoogleProfile[]);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load Google profiles.");
    } finally {
      setReadingProfiles(false);
    }
  }

  if (!setup || !draft) {
    return <Dialog title={`Google replies for ${business.name}`} onClose={onClose}>
      {loadError ? <Problem message={loadError} /> : <p className="text-sm text-slate-600">Loading reply settings…</p>}
    </Dialog>;
  }

  const saved = setup.settings;
  const profileChanged = profileKey(saved) !== profileKey(draft);
  const templatesChanged = REPLY_RATINGS.some((rating) => saved.templates[rating] !== draft.templates[rating].trim());
  const toneChanged = saved.tone !== draft.tone.trim();
  const ruleChanged = profileChanged || saved.mode !== draft.mode || templatesChanged || (draft.mode === "ai" && toneChanged);
  const needsApproval = draft.enabled && (!saved.enabled || ruleChanged);
  const dirty = ruleChanged || saved.enabled !== draft.enabled || toneChanged;
  const selected = profileKey(draft);
  const hasSelectedOption = profiles?.some((profile) => profileKey(profile) === selected);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!dirty || (needsApproval && !confirmed)) return;
    const data = await run(url, "PATCH", { ...draft, confirmed });
    if (data) {
      const settings = data.settings as ReplySettingsView;
      setSetup((previous) => previous && { ...previous, settings });
      setDraft(settings);
      setConfirmed(false);
      setNote(settings.enabled ? "Auto-replies are enabled." : "Reply settings saved.");
    }
  }

  async function checkNow() {
    setNote("");
    const data = await run(url, "POST");
    if (!data) return;
    const settings = data.settings as ReplySettingsView;
    const result = data.result as { posted: number; error?: string; skipped?: boolean };
    setSetup((previous) => previous && { ...previous, settings });
    setDraft(settings);
    if (!result.error) setNote(result.skipped ? "A check is already running or the settings changed." : `Check complete. ${result.posted} ${result.posted === 1 ? "reply" : "replies"} posted.`);
  }

  async function createLink() {
    const data = await run(`${url}/connection`, "POST");
    if (typeof data?.url === "string") setInvite(data.url);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(invite);
      setNote("Connection link copied.");
    } catch {
      setNote("Select and copy the link above.");
    }
  }

  function refreshConnection() {
    setProfiles(null);
    setConfirmed(false);
    setLoadError("");
    setReload((value) => value + 1);
  }

  async function disconnect() {
    if (!confirm("Disconnect this client’s Google account and stop auto-replies?")) return;
    if (await run(`${url}/connection`, "DELETE")) {
      setInvite("");
      setNote("Google account disconnected. Auto-replies are off.");
      refreshConnection();
    }
  }

  return (
    <Dialog title={`Google replies for ${business.name}`} onClose={onClose} onSubmit={save} wide
      footer={<DialogButtons onClose={onClose} busy={busy} disabled={!dirty || (needsApproval && !confirmed)} label="Save reply settings" />}>
      <fieldset disabled={busy} className="space-y-4">
        <div className="rounded-xl border border-slate-200 p-3.5">
          <p className={LABEL}>Client Google connection</p>
          <p className="text-sm text-slate-600">
            {setup.clientConnected ? "The client has connected their Google account." : "Share a private link so the client can connect the Google account that manages their listing."}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={`${PLAIN} ring-1 ring-slate-200`} disabled={!setup.clientConnectConfigured || dirty} onClick={createLink}>{setup.clientConnected ? "Create reconnect link" : "Create client link"}</button>
            <button type="button" className={PLAIN} disabled={dirty} onClick={refreshConnection}>Refresh connection</button>
            {setup.clientConnected && <button type="button" className={PLAIN} disabled={dirty} onClick={disconnect}>Disconnect</button>}
          </div>
          {!setup.clientConnectConfigured && <p className="mt-2 text-xs text-slate-500">Configure the client OAuth credentials and connection secret to create links.</p>}
          {invite && <div className="mt-2 flex flex-wrap gap-2">
            <input aria-label="Private Google connection link" className={`${FIELD} min-w-48 flex-1`} readOnly value={invite} onFocus={(event) => event.target.select()} />
            <button type="button" className={PLAIN} onClick={copyLink}>Copy link</button>
            <p className="w-full text-xs text-slate-500">Share only with this client. The link expires after 24 hours or once used.</p>
          </div>}
        </div>
        <div>
          <label htmlFor="reply-profile" className={LABEL}>Google Business Profile</label>
          <div className="flex flex-wrap gap-2">
            <select id="reply-profile" className={`${FIELD} min-w-48 flex-1`} value={selected} onChange={(e) => {
              const [accountId = "", locationId = ""] = e.target.value.split(":");
              update({ accountId, locationId, ...(locationId ? {} : { enabled: false }) });
            }}>
              <option value="">No profile linked</option>
              {selected && !hasSelectedOption && <option value={selected}>Linked location {draft.locationId}</option>}
              {profiles?.map((profile) => <option value={profileKey(profile)} key={profileKey(profile)}>{profile.title}{profile.address ? ` · ${profile.address}` : ""} · {profile.locationId} ({profile.accountId})</option>)}
            </select>
            <button type="button" disabled={!setup.googleConfigured || readingProfiles} className={`${PLAIN} ring-1 ring-slate-200`} onClick={loadProfiles}>
              <RefreshCw size={15} className={readingProfiles ? "animate-spin" : ""} /> {readingProfiles ? "Loading…" : "Load profiles"}
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {!setup.googleConfigured ? "Connect the client’s Google account to load their profiles." : profiles?.length === 0 ? "No profiles found. Ask the client to connect an account that manages their listing." : "Select the client’s verified location from the connected account."}
          </p>
        </div>

        <div>
          <label htmlFor="reply-mode" className={LABEL}>Reply mode</label>
          <select id="reply-mode" value={draft.mode} className={FIELD} onChange={(e) => update({ mode: e.target.value as ReplyMode })}>
            <option value="template">Template</option>
            <option value="ai">AI with API key</option>
          </select>
        </div>

        {draft.mode === "ai" && (
          <div>
            <label htmlFor="reply-tone" className={LABEL}>AI writing instructions</label>
            <textarea id="reply-tone" rows={2} className={FIELD} maxLength={300} value={draft.tone} onChange={(e) => update({ tone: e.target.value })} placeholder="Optional. Example: friendly, concise, and no emojis." />
            <p className="mt-1 text-xs text-slate-500">{setup.aiConfigured ? "AI uses the review text to personalize replies." : "Set the server’s reply AI API key and model to enable this mode."}</p>
          </div>
        )}

        <div>
          <p className={LABEL}>{draft.mode === "ai" ? "Fallback templates by rating" : "Reply templates by rating"}</p>
          {draft.mode === "ai" && <p className="mb-2 text-xs text-slate-500">The matching template is used if AI is unavailable or can’t write a suitable public reply.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {REPLY_RATINGS.map((rating) => (
              <div key={rating}>
                <label htmlFor={`reply-template-${rating}`} className={LABEL}>{rating} {rating === 1 ? "star" : "stars"}</label>
                <textarea
                  id={`reply-template-${rating}`}
                  rows={3}
                  className={FIELD}
                  required
                  value={draft.templates[rating]}
                  maxLength={REPLY_TEMPLATE_LENGTH}
                  onChange={(e) => update({ templates: { ...draft.templates, [rating]: e.target.value } })}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2 rounded-xl border border-slate-200 p-3.5">
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <input type="checkbox" checked={draft.enabled} onChange={(e) => update({ enabled: e.target.checked })} className="accent-accent" />
            Enable auto-replies
          </label>
          <p className="text-xs text-slate-600">This rule applies to new, unanswered reviews at every star rating once enabled.</p>
          {saved.needsRatingApproval && <p className="text-xs font-medium text-amber-800">The previous rule covered 5-star reviews. Get approval for all ratings and enable the updated rule.</p>}
          {needsApproval && <label className="flex items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" required checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1 accent-accent" />
            {draft.mode === "ai"
              ? "The client explicitly approved auto-replies for all ratings, these fallback templates, and sending review text to the AI provider."
              : "The client explicitly approved auto-replies for all ratings and these templates."}
          </label>}
        </div>
      </fieldset>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className={`${PLAIN} ring-1 ring-slate-200`} disabled={!saved.enabled || dirty || busy} onClick={checkNow}>Check now</button>
        <a className={PLAIN} href="https://business.google.com/locations" target="_blank" rel="noreferrer"><ExternalLink size={15} /> Open in Google</a>
      </div>
      {saved.lastCheckAt && <p className="mt-2 text-xs text-slate-500">Last check {new Date(saved.lastCheckAt).toLocaleString()} · {saved.lastPosted} posted</p>}
      {note && <p role="status" className="mt-2 text-sm font-medium text-emerald-800">{note}</p>}
      <Problem message={error || loadError || saved.lastError || undefined} />
    </Dialog>
  );
}
