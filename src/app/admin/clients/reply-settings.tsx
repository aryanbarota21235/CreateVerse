"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, ExternalLink, Link2, MessageCircle, RefreshCw } from "lucide-react";
import { CARD, FIELD, LABEL, PLAIN, PRIMARY } from "@/lib/reviews/look";
import { NAME_TAG, REPLY_RATINGS, REPLY_TEMPLATE_LENGTH, type GoogleProfile, type ReplyMode, type ReplySettingsView } from "@/lib/reviews/replies-types";
import type { ReviewBusiness } from "@/lib/reviews/types";
import Link from "next/link";
import { Problem, useAction } from "../ui";

type Setup = {
  settings: ReplySettingsView;
  googleConfigured: boolean;
  clientConnectConfigured: boolean;
  clientConnected: boolean;
  aiConfigured: boolean;
  missingServerSettings: string[];
  paidUp: boolean;
};
type Rule = Pick<ReplySettingsView, "accountId" | "locationId" | "mode" | "templates" | "tone" | "enabled">;
const profileKey = (profile: Pick<GoogleProfile, "accountId" | "locationId">) => profile.locationId ? `${profile.accountId}:${profile.locationId}` : "";
const OUTLINE = `${PLAIN} ring-1 ring-slate-200`;

function Step({ n, title, done, locked, lockedText, children }: { n: number; title: string; done: boolean; locked?: boolean; lockedText?: string; children: ReactNode }) {
  return (
    <section className={`rounded-2xl bg-white p-4 ring-1 ${done ? "ring-emerald-200" : "ring-[#102A43]/[0.08]"}`}>
      <div className="flex items-center gap-3">
        <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${done ? "bg-emerald-600 text-white" : locked ? "bg-slate-100 text-slate-400" : "bg-accent text-white"}`}>
          {done ? <Check size={15} /> : n}
        </span>
        <h3 className={`text-[15px] font-semibold ${locked ? "text-slate-400" : "text-[#102A43]"}`}>{title}</h3>
        {done && <span className="ml-auto text-xs font-semibold text-emerald-700">Done</span>}
      </div>
      {locked ? <p className="mt-2 pl-10 text-sm text-slate-500">{lockedText}</p> : <div className="mt-3 space-y-3 sm:pl-10">{children}</div>}
    </section>
  );
}

/**
 * The four setup steps for a client's Google auto-replies, and the button that checks for new reviews now.
 * `connectionOnly` shows just the first two (connect Google, choose the listing): the Google connection card on
 * Overview, shared by Auto-replies, Google posts and Performance. Without it (the Auto-replies tab) only the
 * reply steps show, with a line pointing to Overview for the connection.
 */
export default function ReplySettings({ business, connectionOnly = false, onSaved }: { business: ReviewBusiness; connectionOnly?: boolean; onSaved?: () => void }) {
  const url = `/api/admin/businesses/${business.id}/replies`;
  const [setup, setSetup] = useState<Setup | null>(null);
  const [draft, setDraft] = useState<Rule | null>(null);
  const [profiles, setProfiles] = useState<GoogleProfile[] | null>(null);
  const [readingProfiles, setReadingProfiles] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [note, setNote] = useState("");
  const [invite, setInvite] = useState("");
  // Older reviews (written before auto-replies were turned on): null until counted.
  const [older, setOlder] = useState<{ unreplied: number; total: number } | null>(null);
  // "Try the AI": a sample review and what the AI would post for it (never posted).
  const [sample, setSample] = useState("Listed my clients' flats here and got genuine buyer calls within a week. Very happy.");
  const [sampleStars, setSampleStars] = useState(5);
  const [tried, setTried] = useState<{ reply: string; ai: boolean; problem?: string } | null>(null);
  const [reload, setReload] = useState(0);
  const { run, busy, error } = useAction();
  const router = useRouter();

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

  // While a link is out, check every few seconds whether the client has finished connecting.
  const waiting = Boolean(invite) && setup !== null && !setup.clientConnected;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(async () => {
      try {
        const response = await fetch(url);
        const data = (await response.json()) as Setup;
        if (response.ok && data.clientConnected) {
          setSetup((previous) => previous && { ...previous, clientConnected: true, googleConfigured: data.googleConfigured });
          setInvite("");
          setNote("The client connected their Google account. Now choose their location.");
          // The status in the page header and on the tab comes from the server: read it again.
          router.refresh();
        }
      } catch {
        /* the next tick tries again */
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [waiting, url, router]);

  async function loadProfiles() {
    setReadingProfiles(true);
    setLoadError("");
    try {
      const response = await fetch(`${url}/connection`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load Google profiles.");
      const list = data.profiles as GoogleProfile[];
      setProfiles(list);
      // One location only: pick it, so the admin does not have to.
      if (list.length === 1) setDraft((previous) => previous && !previous.locationId ? { ...previous, accountId: list[0].accountId, locationId: list[0].locationId } : previous);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load Google profiles.");
    } finally {
      setReadingProfiles(false);
    }
  }

  const connected = Boolean(setup?.googleConfigured);
  useEffect(() => {
    if (connectionOnly && connected && profiles === null && !readingProfiles) loadProfiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  function update(patch: Partial<Rule>) {
    setDraft((previous) => previous && { ...previous, ...patch });
    setConfirmed(false);
    setNote("");
  }

  if (!setup || !draft) {
    return <section className={`${CARD} p-5`}>
      {loadError ? <Problem message={loadError} /> : <p className="text-sm text-slate-600">{connectionOnly ? "Loading the Google connection…" : "Loading reply settings…"}</p>}
    </section>;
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
  const located = Boolean(draft.locationId);
  const aiBlocked = draft.mode === "ai" && !setup.aiConfigured;
  const missing = setup.missingServerSettings;
  const phone = business.phone.replace(/\D/g, "");
  const whatsapp = invite && phone
    ? `https://wa.me/${phone.length === 10 ? `91${phone}` : phone}?text=${encodeURIComponent(`Hi, please open this link and sign in with the Google account that manages ${business.name} on Google Maps, then press Allow. It lets CreateVerse reply to your Google reviews and read your Google numbers (listing and website). The link works once, for 24 hours.\n\n${invite}`)}`
    : "";

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!dirty || (needsApproval && !confirmed) || aiBlocked) return;
    const data = await run(url, "PATCH", { ...draft, confirmed });
    if (data) {
      const settings = data.settings as ReplySettingsView;
      setSetup((previous) => previous && { ...previous, settings });
      setDraft(settings);
      setConfirmed(false);
      onSaved?.();
      setNote(connectionOnly ? (!settings.locationId ? "Saved. No listing is chosen." : saved.enabled && !settings.enabled ? "Listing saved. Auto-replies were switched off because the listing changed: turn them on again in Auto-replies." : "Listing saved. Auto-replies, Google posts and Performance use this listing.") : settings.enabled ? (setup?.paidUp ? "Auto-replies are on. New reviews get a reply at the next daily check (about 10 a.m.)." : "Saved. Auto-replies start once a payment is recorded.") : "Reply settings saved. Auto-replies are off.");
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
    if (!result.error) setNote(result.skipped ? "A check is already running or the settings changed. Try again in a minute." : `Check complete. ${result.posted} ${result.posted === 1 ? "reply" : "replies"} posted.`);
  }

  async function trySample() {
    setTried(null);
    const data = await run(url, "POST", { sample, stars: sampleStars, tone: draft?.tone ?? "" });
    if (data) setTried(data.sample as { reply: string; ai: boolean; problem?: string });
  }

  async function countOlder() {
    setNote("");
    const data = await run(url, "POST", { older: "count" });
    if (data) setOlder(data.count as { unreplied: number; total: number });
  }

  async function replyOlder() {
    if (!older) return;
    const batch = Math.min(older.unreplied, draft?.mode === "ai" ? 6 : 20);
    if (!confirm(`Post public replies on Google to ${batch} of the ${older.unreplied} ${older.unreplied === 1 ? "review" : "reviews"} with no reply, written the way the settings above say? They can only be removed on Google.`)) return;
    setNote("");
    const data = await run(url, "POST", { older: true });
    if (!data) return;
    const settings = data.settings as ReplySettingsView;
    const result = data.result as { posted: number; error?: string; skipped?: boolean; remaining?: number };
    setSetup((previous) => previous && { ...previous, settings });
    setDraft(settings);
    if (result.skipped) { setNote("A check is already running or the settings changed. Try again in a minute."); return; }
    const left = result.error ? Math.max(older.unreplied - result.posted, 0) : result.remaining ?? 0;
    setOlder({ ...older, unreplied: left });
    if (!result.error) setNote(`${result.posted} ${result.posted === 1 ? "reply" : "replies"} posted.${left ? ` ${left} still to go: press the button again.` : " Every review now has a reply."}`);
  }

  async function createLink() {
    setNote("");
    const data = await run(`${url}/connection`, "POST");
    if (typeof data?.url === "string") setInvite(data.url);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(invite);
      setNote("Link copied. Send it to the client.");
    } catch {
      setNote("Select the link above and copy it.");
    }
  }

  function refreshConnection() {
    setProfiles(null);
    setInvite("");
    setConfirmed(false);
    setLoadError("");
    setNote("");
    setReload((value) => value + 1);
  }

  async function disconnect() {
    if (!confirm("Disconnect this client’s Google account? Auto-replies, Google posts and Performance stop until they connect again.")) return;
    if (await run(`${url}/connection`, "DELETE")) {
      refreshConnection();
      onSaved?.();
      setNote("Google account disconnected. Auto-replies, Google posts and Performance wait until it is connected again.");
    }
  }

  const status = !connected ? "Not connected"
    : !saved.locationId ? "Connected, no location chosen"
    : saved.enabled ? (setup.paidUp ? "On" : "On, but paused until a payment is recorded")
    : "Off";

  return (
    <form onSubmit={save}>
      {!connectionOnly && (
        <p className="mb-3 text-sm text-slate-600">
          Status: <span className="font-semibold text-[#102A43]">{status}</span>. Replies go out once a day, at about 10 a.m., to reviews written after auto-replies were turned on. Reviews from before that are answered only when you press <b>Reply to older reviews</b>.
        </p>
      )}

      {missing.length > 0 && (
        <div className="mb-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
          <p className="font-semibold">The website is missing Google settings, so client links can’t be made yet.</p>
          <p className="mt-1">In Vercel, open the project → Settings → Environment Variables, add these, then redeploy:</p>
          <ul className="mt-1 list-disc pl-5 font-mono text-xs">{missing.map((name) => <li key={name}>{name}</li>)}</ul>
          <p className="mt-1 text-xs">GBP_CLIENT_ID and GBP_CLIENT_SECRET come from Google Cloud → APIs &amp; Services → Credentials (OAuth client, Web application, redirect URI https://www.createverse.in/api/reviews/google/callback). GBP_CONNECTION_SECRET and CRON_SECRET are any long random text you make up; never change GBP_CONNECTION_SECRET later.</p>
        </div>
      )}

      <fieldset disabled={busy} className="space-y-3">
        {connectionOnly ? <>
        <Step n={1} title="Connect the client’s Google account" done={connected}>
          {connected ? (
            <>
              <p className="text-sm text-slate-600">{setup.clientConnected ? "The client has connected the Google account that manages their listing." : "Using the CreateVerse Google account that already manages this listing."}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={OUTLINE} disabled={!setup.clientConnectConfigured || dirty} onClick={createLink}><Link2 size={15} /> New link to reconnect</button>
                {setup.clientConnected && <button type="button" className={PLAIN} disabled={dirty} onClick={disconnect}>Disconnect</button>}
              </div>
            </>
          ) : (
            <>
              <ol className="list-decimal space-y-0.5 pl-5 text-sm text-slate-600">
                <li>Press <b>Create link</b> and send it to the client (WhatsApp is easiest).</li>
                <li>The client opens it, signs in with the Google account that owns or manages their business on Google Maps, and presses <b>Allow</b>.</li>
                <li>This step turns green by itself once they’re done. The link works once, for 24 hours.</li>
              </ol>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={invite ? OUTLINE : PRIMARY} disabled={!setup.clientConnectConfigured || dirty} onClick={createLink}><Link2 size={15} /> {invite ? "Make a new link" : "Create link"}</button>
                <button type="button" className={PLAIN} disabled={dirty} onClick={refreshConnection}><RefreshCw size={15} /> Check again</button>
              </div>
            </>
          )}
          {invite && (
            <div className="space-y-2 rounded-xl bg-slate-50 p-3">
              <input aria-label="Private Google connection link" className={FIELD} readOnly value={invite} onFocus={(event) => event.target.select()} />
              <div className="flex flex-wrap gap-2">
                <button type="button" className={OUTLINE} onClick={copyLink}><Copy size={15} /> Copy link</button>
                {whatsapp
                  ? <a className={OUTLINE} href={whatsapp} target="_blank" rel="noreferrer"><MessageCircle size={15} /> Send on WhatsApp</a>
                  : <span className="self-center text-xs text-slate-500">Add the client’s phone in the Details tab to send it on WhatsApp.</span>}
              </div>
              {waiting && <p className="text-xs text-slate-500">Waiting for the client to connect…</p>}
            </div>
          )}
        </Step>

        <Step n={2} title="Choose the business location" done={connected && located} locked={!connected} lockedText="Available once the Google account is connected.">
          <p className="text-sm text-slate-600">These are the Google Maps listings the connected account manages. Pick this client’s shop.</p>
          <div className="flex flex-wrap gap-2">
            <select id="reply-profile" aria-label="Google Business Profile" className={`${FIELD} min-w-48 flex-1`} value={selected} onChange={(e) => {
              const [accountId = "", locationId = ""] = e.target.value.split(":");
              // A new listing needs the client's OK for replies again, so it switches them off; they are turned on again in Auto-replies.
              update({ accountId, locationId, ...(locationId && !saved.enabled ? {} : { enabled: false }) });
            }}>
              <option value="">{readingProfiles ? "Loading listings…" : "Choose a listing"}</option>
              {selected && !hasSelectedOption && <option value={selected}>Saved listing ({draft.locationId})</option>}
              {profiles?.map((profile) => <option value={profileKey(profile)} key={profileKey(profile)}>{profile.title}{profile.address ? ` · ${profile.address}` : ""}</option>)}
            </select>
            <button type="button" disabled={readingProfiles} className={OUTLINE} onClick={loadProfiles}>
              <RefreshCw size={15} className={readingProfiles ? "animate-spin" : ""} /> Reload
            </button>
          </div>
          {profiles?.length === 0 && <p className="text-xs text-amber-800">This Google account doesn’t manage any listing. Ask the client to connect the account that does (Disconnect, then send a new link).</p>}
        </Step>
        </> : (
          <p className={`rounded-2xl p-4 text-sm ring-1 ${connected && located ? "bg-white text-slate-600 ring-emerald-200" : "bg-amber-50 text-amber-900 ring-amber-200"}`}>
            Google account and listing: <b>{!connected ? "not connected" : !located ? "connected, no listing chosen" : "connected, listing chosen"}</b>.{" "}
            They are set up once for all Google services, in <Link href={`/admin/clients/${business.id}`} className="font-semibold underline">Overview → Google connection</Link>.
          </p>
        )}

        {!connectionOnly && <>
        <Step n={1} title="Write the replies" done={connected && located && !aiBlocked} locked={!connected || !located} lockedText="Available once a location is chosen.">
          <div>
            <label htmlFor="reply-mode" className={LABEL}>How replies are written</label>
            <select id="reply-mode" value={draft.mode} className={FIELD} onChange={(e) => update({ mode: e.target.value as ReplyMode })}>
              <option value="template">Same reply for each star rating (templates below)</option>
              <option value="ai" disabled={!setup.aiConfigured && saved.mode !== "ai"}>AI writes a reply to each review{setup.aiConfigured ? "" : " (not set up yet)"}</option>
            </select>
            {aiBlocked && <p className="mt-1 text-xs text-slate-500">AI replies aren’t set up yet. Switch to the same reply for each star rating.</p>}
          </div>
          {draft.mode === "ai" && (
            <div>
              <label htmlFor="reply-tone" className={LABEL}>Instructions for the AI (optional)</label>
              <textarea id="reply-tone" rows={2} className={FIELD} maxLength={300} value={draft.tone} onChange={(e) => update({ tone: e.target.value })} placeholder="Example: friendly, short, no emojis." />
            </div>
          )}
          <div>
            <p className={LABEL}>{draft.mode === "ai" ? "Backup replies (used if the AI can’t write a safe one)" : "Reply for each star rating"}</p>
            <p className="mb-2 text-xs text-slate-500">
              {NAME_TAG} becomes the reviewer’s first name from Google (“Hi Dev,”), or “there” when Google doesn’t show one.
              {draft.mode === "ai" && " The AI writes the middle; the Hi line and sign-off come from these."}
            </p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {REPLY_RATINGS.map((rating) => (
                <div key={rating}>
                  <label htmlFor={`reply-template-${rating}`} className="mb-1 block text-xs font-semibold text-slate-600">{"★".repeat(rating)} {rating} {rating === 1 ? "star" : "stars"}</label>
                  <textarea id={`reply-template-${rating}`} rows={7} className={FIELD} required value={draft.templates[rating]} maxLength={REPLY_TEMPLATE_LENGTH}
                    onChange={(e) => update({ templates: { ...draft.templates, [rating]: e.target.value } })} />
                </div>
              ))}
            </div>
          </div>
        </Step>

        <Step n={2} title="Get the client’s OK and turn on" done={saved.enabled && !dirty} locked={!connected || !located} lockedText="Available once a location is chosen.">
          {!setup.paidUp && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">No payment covers today. You can turn this on now, but replies start only after you record a payment.</p>}
          {saved.needsRatingApproval && <p className="text-xs font-medium text-amber-800">The earlier rule covered only 5-star reviews. Get the client’s OK for all ratings and turn it on again.</p>}
          {/* One tick: turning it on is the client's OK for the replies above. */}
          <label className="flex items-start gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={draft.enabled && (!needsApproval || confirmed)}
              onChange={(e) => {
                update({ enabled: e.target.checked });
                setConfirmed(e.target.checked);
              }}
              className="mt-0.5 size-4 accent-accent"
            />
            <span>
              <b className="text-slate-900">Turn on auto-replies for new Google reviews (all star ratings).</b>{" "}
              {draft.mode === "ai"
                ? "The client agreed to these replies, the backup replies, and their review text being sent to the AI service."
                : "The client agreed to the replies above."}
            </span>
          </label>
          <p className="text-xs text-slate-500">Press <b>Save reply settings</b> below to apply.</p>
        </Step>
        </>}
      </fieldset>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!connectionOnly && <>
          <button type="button" className={OUTLINE} disabled={!saved.enabled || !setup.paidUp || dirty || busy} onClick={checkNow}>Check for new reviews now</button>
          <a className={PLAIN} href="https://business.google.com/reviews" target="_blank" rel="noreferrer"><ExternalLink size={15} /> Open Google reviews</a>
        </>}
        <span className="flex-1" />
        {dirty && <button type="button" className={PLAIN} disabled={busy} onClick={() => { setDraft(saved); setConfirmed(false); setNote(""); }}>Discard changes</button>}
        <button className={PRIMARY} disabled={busy || !dirty || (needsApproval && !confirmed) || aiBlocked}>{busy ? "Saving…" : connectionOnly ? "Save listing" : "Save reply settings"}</button>
      </div>
      {!connectionOnly && draft.mode === "ai" && setup.aiConfigured && (
        <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-700 ring-1 ring-slate-200">
          <p className="font-semibold text-slate-900">Try the AI</p>
          <p className="mt-1 text-xs text-slate-500">Type a review and see the reply the AI would post, with the instructions above. Nothing goes to Google.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <select aria-label="Stars" className={`${FIELD} w-auto`} value={sampleStars} onChange={(e) => setSampleStars(Number(e.target.value))}>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
            </select>
            <textarea aria-label="Sample review" rows={2} className={`${FIELD} min-w-0 flex-1`} value={sample} onChange={(e) => setSample(e.target.value)} />
          </div>
          <button type="button" className={`${OUTLINE} mt-2`} disabled={busy || !sample.trim()} onClick={trySample}>{busy ? "Writing…" : "Write a sample reply"}</button>
          {tried && (
            <div className="mt-2 rounded-xl bg-white p-3 ring-1 ring-slate-200">
              <p className={`text-xs font-semibold ${tried.ai ? "text-emerald-800" : "text-amber-800"}`}>{tried.ai ? "Written by the AI" : `Backup reply would be used. ${tried.problem ?? ""}`}</p>
              <p className="mt-1 whitespace-pre-line text-slate-800">{tried.reply.replace(/\{name\}/g, "Rohit")}</p>
            </div>
          )}
        </div>
      )}
      {!connectionOnly && saved.enabled && setup.paidUp && !dirty && (
        <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-700 ring-1 ring-slate-200">
          <p className="font-semibold text-slate-900">Older reviews</p>
          <p className="mt-1 text-xs text-slate-500">The daily check leaves the reviews from before auto-replies were turned on. Count them first, then reply to them here, a few at a time.</p>
          {older === null ? (
            <button type="button" className={`${OUTLINE} mt-2`} disabled={busy} onClick={countOlder}>Count reviews with no reply</button>
          ) : older.unreplied === 0 ? (
            <p className="mt-2 font-medium text-emerald-800">All {older.total} reviews on Google have a reply.</p>
          ) : (
            <>
              <p className="mt-2"><b>{older.unreplied}</b> of {older.total} reviews on Google have no reply yet.</p>
              <button type="button" className={`${PRIMARY} mt-2`} disabled={busy} onClick={replyOlder}>
                {busy ? "Replying…" : `Reply to older reviews (${Math.min(older.unreplied, draft.mode === "ai" ? 6 : 20)} now)`}
              </button>
            </>
          )}
        </div>
      )}
      {!connectionOnly && saved.lastCheckAt && <p className="mt-2 text-xs text-slate-500">Last check {new Date(saved.lastCheckAt).toLocaleString("en-IN")} · {saved.lastPosted} {saved.lastPosted === 1 ? "reply" : "replies"} posted</p>}
      {note && <p role="status" className="mt-2 text-sm font-medium text-emerald-800">{note}</p>}
      <Problem message={error || loadError || (connectionOnly ? undefined : saved.lastError) || undefined} />
    </form>
  );
}
