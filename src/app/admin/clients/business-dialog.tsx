"use client";

import { useEffect, useState } from "react";
import { CARD, FIELD, LABEL, PRIMARY } from "@/lib/reviews/look";
import { ALL_INDIA, DEFAULT_PICK_QUESTION, MAX_LANGUAGES, REVIEW_LANGUAGES, googleReviewUrl, isAllIndia, hasReviewQr, slugify, type Plan, type ReviewBusiness, type Service } from "@/lib/reviews/types";
import { Dialog, DialogButtons, Problem, useAction } from "../ui";
import { ServicePlanPicker } from "./service-plan";

export type BusinessForm = {
  name: string;
  sold: Service[];
  slug: string;
  category: string;
  city: string;
  tagline: string;
  services: string;
  pickQuestion: string;
  serviceNotes: Record<string, string>;
  reviewBrief: string;
  languages: string[];
  placeId: string;
  reviewUrl: string;
  contactName: string;
  phone: string;
  email: string;
  planId: string;
};

const BRIEF_EXAMPLE =
  "Reviews from people who listed or found a property on the site: easy to list, genuine calls, no fake leads, quick replies from the team.";
const CHOICES_EXAMPLE = "Property broker, Buyer, Owner";

const testUrl = (f: { placeId: string; reviewUrl: string }) => googleReviewUrl(f);

export const formFrom = (b: Partial<ReviewBusiness>): BusinessForm => ({
  name: b.name ?? "",
  sold: b.sold?.length ? b.sold : ["qr"],
  slug: b.slug ?? slugify(b.name ?? ""),
  category: b.category ?? "",
  city: b.city ?? "Karnal",
  tagline: b.tagline ?? "",
  services: b.services ?? "",
  pickQuestion: b.pickQuestion ?? "",
  serviceNotes: b.serviceNotes ?? {},
  reviewBrief: b.reviewBrief ?? "",
  languages: b.languages?.length ? b.languages : ["English"],
  placeId: b.placeId ?? "",
  reviewUrl: b.reviewUrl ?? "",
  contactName: b.contactName ?? "",
  phone: b.phone ?? "",
  email: b.email ?? "",
  planId: b.planId ?? "",
});

/** Add / edit a review client. Also used to turn a sign-up into a client. */
export default function BusinessDialog({
  title,
  initial,
  plans,
  url,
  method,
  submitLabel,
  slugLocked,
  note,
  initialLink,
  inline,
  onClose,
}: {
  title: string;
  initial: BusinessForm;
  plans: Plan[];
  url: string;
  method: "POST" | "PATCH";
  submitLabel: string;
  /** Existing clients: changing the link breaks printed QR codes, so warn. */
  slugLocked?: string;
  note?: React.ReactNode;
  /** A Google link from a sign-up form, read automatically when the dialog opens */
  initialLink?: string;
  /** Laid on a page (the client's Details tab) instead of in a popup. Saving keeps the form open. */
  inline?: boolean;
  onClose: () => void;
}) {
  const [f, setF] = useState(initial);
  const [slugTouched, setSlugTouched] = useState(Boolean(slugLocked));
  const { run, busy, error } = useAction();
  const [saved, setSaved] = useState(false);
  const qrEnabled = hasReviewQr(f);
  const editing = method === "PATCH";

  const [glink, setGlink] = useState(
    initialLink || initial.reviewUrl || (initial.placeId ? `https://search.google.com/local/writereview?placeid=${initial.placeId}` : ""),
  );
  const [linkState, setLinkState] = useState<"idle" | "checking" | "bad">("idle");
  const [linkError, setLinkError] = useState("");
  // The link text the saved Place ID came from, and the business name Google gave for it.
  const [checkedLink, setCheckedLink] = useState(!initialLink && (initial.placeId || initial.reviewUrl) ? glink.trim() : "");
  const [foundName, setFoundName] = useState("");

  type Found = { placeId: string; reviewUrl: string };
  // Reads the pasted link on the server and fills the Place ID / review link from it.
  async function checkLink(link: string): Promise<Found | null> {
    const value = link.trim();
    if (!value) return null;
    if (value === checkedLink) return { placeId: f.placeId, reviewUrl: f.reviewUrl };
    setLinkState("checking");
    const res = await fetch("/api/admin/google-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ link: value }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) {
      setLinkState("bad");
      setLinkError(data.error || "Couldn't read that link.");
      setF((p) => ({ ...p, placeId: "", reviewUrl: "" }));
      setFoundName("");
      return null;
    }
    const found = { placeId: data.placeId ?? "", reviewUrl: data.reviewUrl ?? "" };
    setLinkState("idle");
    setCheckedLink(value);
    setFoundName(data.name ?? "");
    setF((p) => ({ ...p, ...found }));
    return found;
  }

  useEffect(() => {
    if (initialLink) checkLink(initialLink);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Suggestions while typing the business type. Any other type can be typed as it is.
  const [categories, setCategories] = useState<string[]>([]);
  useEffect(() => {
    fetch("/api/admin/categories")
      .then((r) => r.json())
      .then((d) => setCategories(((d.categories ?? []) as string[]).filter((c) => c !== "Other")))
      .catch(() => setCategories([]));
  }, []);

  const [otherLang, setOtherLang] = useState("");
  function toggleLang(l: string) {
    setF((p) => {
      if (p.languages.includes(l)) return p.languages.length > 1 ? { ...p, languages: p.languages.filter((x) => x !== l) } : p;
      return p.languages.length < MAX_LANGUAGES ? { ...p, languages: [...p.languages, l] } : p;
    });
  }
  function addOther() {
    const l = otherLang.trim().replace(/\b\w/g, (c) => c.toUpperCase());
    if (l && !f.languages.includes(l)) toggleLang(l);
    setOtherLang("");
  }

  const set = (k: Exclude<keyof BusinessForm, "languages" | "sold" | "planId" | "serviceNotes">) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const v = e.target.value;
    setF((p) => ({ ...p, [k]: v, ...(k === "name" && !slugTouched ? { slug: slugify(v) } : {}) }));
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    // A link pasted or changed just before pressing Save is read first, so the new listing is
    // what gets saved (not the old Place ID still in the form).
    let link: Found | null = null;
    if (qrEnabled && glink.trim() && glink.trim() !== checkedLink) {
      link = await checkLink(glink);
      if (!link) return;
    }
    // Service and plan change only in their own dialog, so editing details never moves a client to another plan.
    const details = Object.fromEntries(Object.entries(f).filter(([k]) => k !== "sold" && k !== "planId"));
    const payload = editing ? details : { ...f, ...(!qrEnabled ? { slug: "" } : {}) };
    setSaved(false);
    if (await run(url, method, { ...payload, ...(link ?? {}) })) {
      setSaved(true);
      onClose();
    }
  }

  const hint = "mt-1 text-xs text-slate-500";
  const allIndia = isAllIndia(f.city);
  // The picks as the server saves them (trimmed, single spaces, no repeats), each with its own note.
  const picks = [...new Set(f.services.split(",").map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean))].slice(0, 20);
  // Tab in an empty box puts its example in (a second Tab moves on as usual).
  const tabFill = (example: string, apply: (v: string) => void) => (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === "Tab" && !e.shiftKey && !e.currentTarget.value.trim()) {
      e.preventDefault();
      apply(example);
    }
  };
  const put = (k: "reviewBrief" | "services" | "pickQuestion") => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const setNote = (pick: string, v: string) => setF((p) => ({ ...p, serviceNotes: { ...p.serviceNotes, [pick]: v } }));
  const group = "rounded-2xl bg-white/70 p-4 ring-1 ring-[#102A43]/[0.06] sm:col-span-2";
  const groupTitle = "text-sm font-semibold text-[#102A43]";

  const fields = (
    <>
      {note}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={LABEL} htmlFor="b-name">Business name</label>
          <input id="b-name" required autoFocus={!inline} value={f.name} onChange={set("name")} className={FIELD} placeholder="Sharma Sweets" />
        </div>
        {!editing && <div className={group}>
          <ServicePlanPicker sold={f.sold} planId={f.planId} plans={plans} onChange={(v) => setF((p) => ({ ...p, ...v }))} />
          {qrEnabled && <p className={hint}>The QR goes live once you record a payment.</p>}
        </div>}
        <div>
          <label className={LABEL} htmlFor="b-cat">Type of business</label>
          <input id="b-cat" list="b-cat-list" required={!editing} maxLength={60} autoComplete="off" value={f.category === "Other" ? "" : f.category} onChange={set("category")} className={FIELD} placeholder="e.g. car dealer, bakery, clinic" />
          <datalist id="b-cat-list">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          <p className={hint}>Type it in plain words. Reviews, replies and posts are written for this kind of business.</p>
        </div>
        {qrEnabled && <div>
          <label className={LABEL} htmlFor="b-slug">QR link</label>
          <div className="flex min-h-10 items-center rounded-lg border border-slate-300 bg-white text-[14px] focus-within:border-accent focus-within:ring-2 focus-within:ring-sky-100">
            <span className="pl-3 text-slate-400">/r/</span>
            <input
              id="b-slug"
              value={f.slug}
              onChange={(e) => {
                setSlugTouched(true);
                setF((p) => ({ ...p, slug: slugify(e.target.value) }));
              }}
              className="w-full rounded-lg bg-transparent px-1 py-2 outline-none"
            />
          </div>
          {slugLocked && !slugLocked.startsWith("client-") && f.slug !== slugLocked && <p className="mt-1 text-xs font-medium text-amber-700">Printed QR codes keep working: the old link forwards to the new one.</p>}
        </div>}

        <div className={group}>
          <p className={groupTitle}>Contact</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            <div>
              <label className={LABEL} htmlFor="b-cn">Name</label>
              <input id="b-cn" value={f.contactName} onChange={set("contactName")} className={FIELD} />
            </div>
            <div>
              <label className={LABEL} htmlFor="b-ph">Phone / WhatsApp</label>
              <input id="b-ph" type="tel" value={f.phone} onChange={set("phone")} className={FIELD} />
            </div>
            <div>
              <label className={LABEL} htmlFor="b-em">Email</label>
              <input id="b-em" type="email" value={f.email} onChange={set("email")} className={FIELD} />
            </div>
          </div>
        </div>

        <div>
          <label className={LABEL} htmlFor="b-city">City</label>
          {allIndia ? (
            <p id="b-city" className="flex min-h-10 items-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 text-[14px] text-slate-500">
              Each customer types their own city
            </p>
          ) : (
            <input id="b-city" value={f.city} onChange={set("city")} className={FIELD} placeholder="Karnal" />
          )}
          <label className="mt-2 flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={allIndia}
              onChange={(e) => setF((p) => ({ ...p, city: e.target.checked ? ALL_INDIA : "" }))}
              className="h-4 w-4 accent-[#0b6fa4]"
            />
            No fixed city: ask each customer (all-India business)
          </label>
          <p className={hint}>
            {allIndia
              ? "You type nothing here. After rating, the review page asks the customer \"Which city are you from?\" (with city names suggested as they type), and their reviews name that city: \"best property site in Kurukshetra\". Skipped: \"in India\"."
              : "Reviews name this city (\"best sweet shop in Karnal\"). Leave empty for no place at all."}
          </p>
        </div>
        <div className="sm:col-span-2">
          <span className={LABEL}>{qrEnabled ? "Review languages" : "Default AI reply language"}</span>
          <div className="flex flex-wrap gap-1.5">
            {[...new Set([...f.languages, ...REVIEW_LANGUAGES])].map((l) => {
              const on = f.languages.includes(l);
              const first = f.languages[0] === l;
              return (
                <button
                  type="button"
                  key={l}
                  onClick={() => toggleLang(l)}
                  aria-pressed={on}
                  className={`h-8 rounded-full border px-3 text-xs font-semibold transition-colors ${
                    on ? "border-accent bg-sky-50 text-accent-dim" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  }`}
                >
                  {l}
                  {first && <span className="ml-1 font-normal text-slate-500">(main)</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              value={otherLang}
              onChange={(e) => setOtherLang(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addOther())}
              className={`${FIELD} !w-56`}
              placeholder="Another language"
              aria-label="Add another language"
            />
            <button type="button" onClick={addOther} className="h-10 rounded-[10px] px-3 text-sm font-semibold text-accent-dim hover:bg-sky-50">
              Add
            </button>
          </div>
          <p className={hint}>
            {qrEnabled
              ? `Customers choose from these on the review page. The first one you pick is the main language. Up to ${MAX_LANGUAGES}.`
              : "AI uses the main language for star-only reviews."}
          </p>
        </div>
        {qrEnabled && <>
        <div className="sm:col-span-2">
          <label className={LABEL} htmlFor="b-tag">Line under the name (poster and review page)</label>
          <input id="b-tag" value={f.tagline} onChange={set("tagline")} className={FIELD} placeholder="Optional. Leave empty to show nothing" maxLength={60} />
          <p className={hint}>For example &quot;Unisex Gym, Sector 12&quot; or &quot;Sweets &amp; Namkeen since 1985&quot;. Leave it empty and nothing shows.</p>
        </div>
        <div className={group}>
          <p className={groupTitle}>What the reviews say</p>
          <label className={`${LABEL} mt-3`} htmlFor="b-brief">What should the reviews say? (optional)</label>
          <textarea
            id="b-brief"
            rows={3}
            maxLength={800}
            value={f.reviewBrief}
            onChange={set("reviewBrief")}
            onKeyDown={tabFill(BRIEF_EXAMPLE, put("reviewBrief"))}
            className={`${FIELD} resize-y`}
            placeholder={`${BRIEF_EXAMPLE}  (Tab to use this)`}
          />
          <p className={hint}>
            Press Tab in the empty box to start from the example, then change it. Who writes the reviews and what they talk about, in any language. Every review follows it. Leave empty to use the usual topics for this type of business.
            Low star reviews only take who the reviewer is from here, never the praise.
          </p>

          <label className={`${LABEL} mt-4`} htmlFor="b-svc">Buttons the customer taps after rating (comma separated, optional)</label>
          <textarea
            id="b-svc"
            rows={2}
            value={f.services}
            onChange={set("services")}
            onKeyDown={tabFill(CHOICES_EXAMPLE, put("services"))}
            className={`${FIELD} resize-none`}
            placeholder={`${CHOICES_EXAMPLE}  (Tab to use this)  ·  or  New car, Used car, Car loan`}
          />
          <p className={hint}>
            Each one becomes a button on the review page. The customer taps one, and their reviews are about that. Leave empty to use the saved list for this type of business, if Categories has one. Up to 20.
          </p>

          {picks.length > 0 && <>
            <label className={`${LABEL} mt-4`} htmlFor="b-ask">Heading above those buttons</label>
            <input
              id="b-ask"
              value={f.pickQuestion}
              onChange={set("pickQuestion")}
              onKeyDown={tabFill("You are a…", put("pickQuestion"))}
              maxLength={80}
              className={FIELD}
              placeholder={`${DEFAULT_PICK_QUESTION}  (or Tab for "You are a…")`}
            />
            <p className={hint}>Empty shows &quot;{DEFAULT_PICK_QUESTION}&quot;. When the buttons are kinds of people (broker, owner), use &quot;You are a…&quot;.</p>

            {/* What the customer sees, so the heading and buttons make sense together. */}
            <div className="mt-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200" aria-label="Preview of the review page">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">On the review page</p>
              <p className="mt-1 text-[15px] font-semibold text-slate-900">{f.pickQuestion.trim() || DEFAULT_PICK_QUESTION}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {picks.map((p) => <span key={p} className="rounded-full bg-white px-3 py-1.5 text-[13px] font-medium text-slate-700 ring-1 ring-slate-200">{p}</span>)}
                <span className="rounded-full px-3 py-1.5 text-[13px] text-slate-500 ring-1 ring-slate-200">Something else</span>
              </div>
            </div>

            <p className={`${LABEL} mt-4`}>Review for each button (optional)</p>
            <div className="grid gap-2">
              {picks.map((p) => (
                <div key={p} className="grid gap-1 sm:grid-cols-[9rem_1fr] sm:items-center sm:gap-3">
                  <label htmlFor={`b-note-${p}`} className="truncate text-sm font-medium text-slate-700" title={p}>{p}</label>
                  <input
                    id={`b-note-${p}`}
                    value={f.serviceNotes[p] ?? ""}
                    onChange={(e) => setNote(p, e.target.value)}
                    maxLength={400}
                    className={FIELD}
                    placeholder={f.reviewBrief.trim() ? "Empty: uses \"What should the reviews say?\"" : `Empty: "best ${p.toLowerCase()} in ${allIndia ? "your city" : f.city || "Karnal"}"`}
                  />
                </div>
              ))}
            </div>
            {(() => {
              // A button with no line is guessed from its name alone ("Property broker" read as
              // someone who used a broker), so say which ones still need one.
              const missing = picks.filter((p) => !(f.serviceNotes[p] ?? "").trim());
              return missing.length > 0 ? (
                <p className="mt-2 text-xs font-medium text-amber-700">
                  {missing.join(", ")} {missing.length === 1 ? "has" : "have"} no line yet: {missing.length === 1 ? "its" : "their"} reviews are guessed from the button&apos;s name alone, and can come out from the wrong side.
                </p>
              ) : null;
            })()}
            <p className={hint}>
              What a customer who taps that button would say, e.g. for Property broker: &quot;Listed my properties, got genuine leads, my profit went up&quot;.
              Their reviews follow this line; the box above only fills in what fits them, so a broker&apos;s and a buyer&apos;s reviews never mix.
            </p>
          </>}
        </div>

        <div className={group}>
          <p className={groupTitle}>Google listing</p>
          <label className={`${LABEL} mt-3`} htmlFor="b-glink">Google Maps link of the business</label>
          <input
            id="b-glink"
            value={glink}
            onChange={(e) => setGlink(e.target.value)}
            onBlur={() => checkLink(glink)}
            onPaste={(e) => checkLink(e.clipboardData.getData("text"))}
            className={FIELD}
            placeholder="Paste any Google Maps link or review link"
          />
          <p className={hint}>
            Open the business on Google Maps, tap Share, copy the link and paste it here. No owner access needed.
          </p>
          {linkState === "checking" && <p className="mt-2 text-xs font-medium text-slate-500">Checking link…</p>}
          {linkState === "bad" && <p className="mt-2 text-xs font-medium text-rose-700">{linkError}</p>}
          {(f.placeId || f.reviewUrl) && linkState !== "checking" && (
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs font-medium text-[#3a6729]">
              {foundName ? `✓ Found: ${foundName}.` : "✓ Google listing found."}
              <a href={testUrl(f)} target="_blank" rel="noreferrer" className="text-accent-dim underline">
                Open the review page to check it
              </a>
            </p>
          )}
        </div>
        </>}
      </div>
      <Problem message={error} />
    </>
  );

  if (inline) {
    return (
      <form onSubmit={save} onChange={() => setSaved(false)} aria-label={title} className={`${CARD} p-5`}>
        {fields}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-[#102A43]/[0.06] pt-4">
          {saved && <p role="status" className="text-sm font-medium text-[#3a6729]">Saved.</p>}
          <button disabled={busy} className={PRIMARY}>{busy ? "Saving…" : submitLabel}</button>
        </div>
      </form>
    );
  }
  return (
    <Dialog title={title} onClose={onClose} onSubmit={save} wide footer={<DialogButtons onClose={onClose} busy={busy} label={submitLabel} />}>
      {fields}
    </Dialog>
  );
}
