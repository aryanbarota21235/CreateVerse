"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Star, Shuffle, Check, PenLine, X } from "lucide-react";
import { poppins } from "@/lib/reviews/look";
import { INDIAN_CITIES } from "@/lib/reviews/cities";

/*
 * The page a customer sees after scanning. One card, one question at a time:
 * tap the stars, tap a suggestion (it becomes editable right there), press the button
 * pinned to the bottom. Low ratings get honest wording; the button works for every rating.
 * When the business lists services, a sheet asks what the customer got done right after the
 * first star tap, and the suggestions are about that service.
 * For a business that works all over India, a sheet first asks the customer's city, and the
 * suggestions name it ("best property site in Kurukshetra").
 */

const WORDS = ["", "Poor", "Below average", "Average", "Good", "Excellent"];
const WORD_COLOR = ["", "text-rose-600", "text-orange-600", "text-amber-600", "text-lime-700", "text-emerald-700"];
const WRITE_OWN = -1;

/**
 * The part of the screen the keyboard leaves visible. On phones the keyboard covers the bottom
 * of the page without moving fixed sheets, so a sheet pinned to the bottom would sit under it.
 * The sheets use this box instead of the whole window, so they ride up above the keyboard.
 */
function useVisibleArea(on: boolean) {
  const [area, setArea] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!on || !vv) return setArea(null);
    const update = () => setArea({ top: vv.offsetTop, height: vv.height });
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [on]);
  // Inline style for a sheet's backdrop: exactly over the visible part of the screen.
  return area ? { top: area.top, height: area.height, bottom: "auto" } : undefined;
}
const LOAD_FAILED = "Suggestions didn't load (slow connection). Try again, or write your own below.";

interface Props {
  slug: string;
  name: string;
  category: string;
  googleUrl: string;
  languages: string[];
  /** Services the customer can pick ("SSD upgrade"); empty = no service step */
  services: string[];
  /** The question above the picks; empty = "What did you get done?" */
  question?: string;
  /** All-India business: ask the customer's city first; drafts carry a {city} slot for it. */
  askPlace?: boolean;
  /** Saved suggestions sent with the page, by language then star rating */
  pools: Record<string, Record<number, string[]>>;
}

/** Four drafts from a pool, preferring different openings. */
function pickFour(pool: string[]): string[] {
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const opening = (r: string) => r.split(/\s+/).slice(0, 3).join(" ").toLowerCase();
  const out: string[] = [];
  const seen = new Set<string>();
  for (const r of shuffled) if (out.length < 4 && !seen.has(opening(r))) (seen.add(opening(r)), out.push(r));
  for (const r of shuffled) if (out.length < 4 && !out.includes(r)) out.push(r);
  return out;
}

export default function ReviewFlow({ slug, name, category, googleUrl, languages, services, question, askPlace, pools }: Props) {
  const ask = question?.trim() || "What did you get done?";
  // All-India business: null until the customer answers "Which city are you from?"; "" = skipped.
  const [place, setPlace] = useState<string | null>(askPlace ? null : "");
  const [askingPlace, setAskingPlace] = useState(false);
  const [placeTyped, setPlaceTyped] = useState("");
  // Set by the "Change" chip: after the city, ask the choice again too.
  const changingBoth = useRef(false);
  const fillPlace = (t: string, p = place ?? "") => t.replace(/\{city\}/gi, p.trim() || "India");
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [lang, setLang] = useState(languages[0] ?? "English");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  // null until the customer answers "What did you get done?"; "" = something else / general.
  const [service, setService] = useState<string | null>(services.length ? null : "");
  const [asking, setAsking] = useState(false);
  const sheetArea = useVisibleArea(askingPlace || asking);
  // "Something else": the customer types what they got done.
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const rated = useRef(false);
  // The site's page wrapper animates with a transform, which breaks position:fixed inside it,
  // so the pinned button is portalled to <body>.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const reqId = useRef(0);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  async function load(r: number, language = lang, svc = service ?? "", where = place ?? "") {
    const id = ++reqId.current;
    setError("");
    setPicked(null);
    setText("");

    // Saved general suggestions came with the page: show them instantly.
    const saved = svc ? undefined : pools[language]?.[r];
    if (saved && saved.length) {
      setLoading(false);
      setSuggestions(pickFour(saved).map((t) => fillPlace(t, where)));
      return;
    }

    setLoading(true);
    // A dropped connection or a server that timed out (no JSON back) is tried once more by itself;
    // a clear answer from the server ("Too many requests") is shown as it is.
    const ask = async () => {
      const res = await fetch("/api/reviews/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, rating: r, language, service: svc, place: where }),
      });
      const data = (await res.json().catch(() => null)) as { suggestions?: string[]; error?: string } | null;
      if (data?.error && res.status < 500) return { said: data.error };
      if (!res.ok || !data) throw new Error("no answer");
      return { list: data.suggestions ?? [] };
    };
    try {
      const out = await ask().catch(() => new Promise((ok) => setTimeout(ok, 800)).then(ask));
      if (id !== reqId.current) return;
      if ("said" in out) setError(out.said ?? "");
      else setSuggestions(out.list.map((t) => fillPlace(t, where)));
    } catch {
      if (id === reqId.current) {
        setSuggestions([]);
        setError(LOAD_FAILED);
      }
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }

  function choosePlace(p: string) {
    // "kurukshetra" -> "Kurukshetra", as the server writes it into the review.
    const clean = p.replace(/\s+/g, " ").trim().slice(0, 40).replace(/(^|\s)(\p{Ll})/gu, (_, sp: string, c: string) => sp + c.toUpperCase());
    setPlace(clean);
    setPlaceTyped(clean);
    setAskingPlace(false);
    // Next, what they came for (if not answered yet); else straight to the suggestions.
    if (service === null || changingBoth.current) {
      changingBoth.current = false;
      return setAsking(true);
    }
    if (rating) load(rating, lang, service, clean);
    setTimeout(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  }

  function chooseService(svc: string) {
    setService(svc);
    setAsking(false);
    setTyping(false);
    if (rating) load(rating, lang, svc);
    setTimeout(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  }

  function rate(r: number) {
    const first = rating === 0;
    setRating(r);
    if (!rated.current) {
      rated.current = true;
      fetch("/api/reviews/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, rating: r, type: "rated" }),
        keepalive: true,
      }).catch(() => {});
    }
    if (place === null) {
      // All-India business: first ask where they're from, then what they came for.
      setAskingPlace(true);
      return;
    }
    if (service === null) {
      // First ask what they got done; suggestions load once they answer.
      setAsking(true);
      return;
    }
    load(r);
    if (first) setTimeout(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  }

  function pick(i: number) {
    setPicked(i);
    setText(i === WRITE_OWN ? "" : suggestions[i]);
  }

  // Grow the editor with its text, and focus it when "write my own" is picked.
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text, picked]);
  useEffect(() => {
    if (picked === WRITE_OWN) editorRef.current?.focus();
  }, [picked]);

  async function copyAndGo() {
    const value = text.trim();
    if (!value) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(value);
      ok = true;
    } catch {
      // Older in-app browsers: select the editor's text and copy
      const el = editorRef.current;
      if (el) {
        el.select();
        ok = document.execCommand("copy");
      }
    }
    setCopied(ok);
    fetch("/api/reviews/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // The suggestion they started from (even if edited), so it's never offered again here.
      body: JSON.stringify({
        slug,
        rating,
        type: "copied",
        language: lang,
        service: service ?? "",
        place: place ?? "",
        draft: picked !== null && picked >= 0 ? suggestions[picked] : undefined,
      }),
      keepalive: true,
    }).catch(() => {});
    // Same hand-off RevmeAI uses: copy, then open Google's review link in this tab after half a second.
    setTimeout(() => window.open(googleUrl, "_self"), ok ? 500 : 2000);
  }

  const shown = hover || rating;
  const ready = text.trim().length > 0;

  return (
    <div className="mx-auto w-full max-w-[25rem] pb-40">
      {/* Business */}
      <header className="flex flex-col items-center pt-2 text-center">
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-slate-900">{name}</h1>
        {category && <p className="mt-0.5 text-[13px] text-slate-500">{category}</p>}
      </header>

      {languages.length > 1 && (
        <div className="mt-4 flex justify-center">
          <div className="inline-flex rounded-full bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.06),0_0_0_1px_rgba(15,23,42,0.06)]" role="group" aria-label="Review language">
            {languages.map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={lang === l}
                onClick={() => {
                  setLang(l);
                  if (rating && service !== null) load(rating, l, service);
                }}
                className={`h-8 rounded-full px-3.5 text-[13px] font-medium transition-colors ${lang === l ? "bg-slate-900 text-white" : "text-slate-600"}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      )}

      <main className="mt-5 overflow-hidden rounded-[28px] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_20px_50px_-24px_rgba(15,23,42,0.25)]">
        {/* Rating */}
        <section className="px-6 pb-6 pt-7 text-center">
          <h2 className="text-[19px] font-semibold tracking-[-0.01em] text-slate-900">How was your visit?</h2>
          <div className="mt-5 flex justify-center gap-2" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n > 1 ? "s" : ""}`}
                onMouseEnter={() => setHover(n)}
                onClick={() => rate(n)}
                className="rounded-full p-1 transition-transform duration-150 active:scale-90 motion-reduce:transition-none"
              >
                <Star
                  size={42}
                  strokeWidth={1.4}
                  className={`transition-colors ${n <= shown ? "fill-[#FBBC04] text-[#FBBC04]" : "fill-slate-100 text-slate-300"} ${n === rating ? "scale-110" : ""}`}
                />
              </button>
            ))}
          </div>
          <p className={`mt-2 h-5 text-sm font-semibold ${shown ? WORD_COLOR[shown] : "text-slate-400"}`}>{shown ? WORDS[shown] : "Tap a star to rate"}</p>
        </section>

        {/* Suggestions */}
        {rating > 0 && service !== null && place !== null && (
          <section ref={listRef} className="scroll-mt-4 border-t border-slate-100 px-4 pb-4 pt-5">
            {(services.length > 0 || askPlace) && (
              // One line for both answers ("Buyer · Ambala City"). Change asks the city again (if
              // asked at all), then the choice.
              <button
                type="button"
                onClick={() => {
                  if (askPlace) {
                    changingBoth.current = services.length > 0;
                    setAskingPlace(true);
                  } else setAsking(true);
                }}
                className="mx-2 mb-3 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1.5 text-left text-[13px] text-[#0369A1]"
              >
                <span className="truncate font-semibold">
                  {[services.length > 0 ? service || "General" : "", askPlace ? place || "India" : ""].filter(Boolean).join(" · ")}
                </span>
                <span className="shrink-0 font-semibold underline underline-offset-2">Change</span>
              </button>
            )}
            <div className="flex items-center justify-between px-2">
              <h2 className="text-[15px] font-semibold text-slate-900">Pick what fits, then edit</h2>
              <button
                type="button"
                onClick={() => load(rating, lang, service ?? "")}
                disabled={loading}
                aria-label="Show other suggestions"
                className="flex size-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
              >
                <Shuffle size={17} className={loading ? "animate-pulse" : ""} />
              </button>
            </div>

            <div className="mt-3 space-y-2" aria-live="polite">
              {loading &&
                [0, 1, 2].map((i) => (
                  <div key={i} className="space-y-2 rounded-2xl bg-slate-50 px-4 py-4">
                    <div className="h-3 w-11/12 animate-pulse rounded-full bg-slate-200/80" />
                    <div className="h-3 w-2/3 animate-pulse rounded-full bg-slate-200/80" />
                  </div>
                ))}

              {error && (
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-[13px] text-rose-700">
                  <p>{error}</p>
                  <button type="button" onClick={() => load(rating, lang, service ?? "")} className="shrink-0 rounded-full bg-white px-3 py-1.5 font-semibold text-rose-700 ring-1 ring-rose-200">
                    Try again
                  </button>
                </div>
              )}

              {!loading &&
                suggestions.map((s, i) =>
                  picked === i ? (
                    <Editor key={i} refEl={editorRef} value={text} onChange={setText} />
                  ) : (
                    <button
                      key={i}
                      type="button"
                      onClick={() => pick(i)}
                      className="block w-full rounded-2xl bg-slate-50 px-4 py-3.5 text-left text-[15px] leading-relaxed text-slate-700 transition-colors hover:bg-slate-100 active:bg-slate-100"
                    >
                      {s}
                    </button>
                  ),
                )}

              {!loading &&
                (picked === WRITE_OWN ? (
                  <Editor refEl={editorRef} value={text} onChange={setText} placeholder="Write about your visit in your own words" />
                ) : (
                  <button
                    type="button"
                    onClick={() => pick(WRITE_OWN)}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 px-4 py-3 text-sm font-medium text-slate-600 hover:border-slate-400 hover:text-slate-900"
                  >
                    <PenLine size={15} /> Write my own
                  </button>
                ))}
            </div>
          </section>
        )}
      </main>

      <a href="https://www.createverse.in/services/google-review-qr" className="mt-8 flex flex-col items-center gap-1 text-[11px] text-slate-400">
        Powered by
        <Image src="/logo.png" alt="CreateVerse" width={88} height={36} className="h-auto w-[88px] opacity-80" />
      </a>

      {/* Which city are you from? (all-India businesses) */}
      {askingPlace && mounted && createPortal(
        <div className={`${poppins.className} fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center`} style={sheetArea} onClick={() => choosePlace(place ?? "")}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="place-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[25rem] rounded-t-[28px] bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl sm:rounded-[28px] sm:pt-5"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" aria-hidden />
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="place-title" className="text-[18px] font-semibold tracking-[-0.01em] text-slate-900">Which city are you from?</h2>
                <p className="mt-0.5 text-[13px] text-slate-500">We&apos;ll put it in your review.</p>
              </div>
              <button
                type="button"
                onClick={() => choosePlace(place ?? "")}
                aria-label="Close"
                className="-mr-1 flex size-9 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                choosePlace(placeTyped);
              }}
            >
              <label htmlFor="place-own" className="sr-only">Your city</label>
              <input
                id="place-own"
                autoFocus
                value={placeTyped}
                maxLength={40}
                autoComplete="off"
                onChange={(e) => setPlaceTyped(e.target.value)}
                placeholder="e.g. Kurukshetra"
                className="h-12 min-w-0 flex-1 rounded-full bg-slate-100 px-4 text-[16px] text-slate-900 outline-none ring-[#0284C7] placeholder:text-slate-400 focus:bg-white focus:ring-2"
              />
              <button type="submit" className="h-12 shrink-0 rounded-full bg-slate-900 px-5 text-[14px] font-semibold text-white">
                {placeTyped.trim() ? "Next" : "Skip"}
              </button>
            </form>
            {/* Cities starting with what they typed (then containing it); one tap picks it. */}
            {(() => {
              const q = placeTyped.trim().toLowerCase();
              if (!q) return null;
              const starts = INDIAN_CITIES.filter((c) => c.toLowerCase().startsWith(q));
              const has = INDIAN_CITIES.filter((c) => !starts.includes(c) && c.toLowerCase().includes(q));
              const hits = [...starts, ...has].filter((c) => c.toLowerCase() !== q).slice(0, 4);
              return hits.length ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {hits.map((c) => (
                    <button key={c} type="button" onClick={() => choosePlace(c)} className="h-10 rounded-full bg-slate-100 px-4 text-[14px] font-medium text-slate-800 hover:bg-slate-200">
                      {c}
                    </button>
                  ))}
                </div>
              ) : null;
            })()}
          </div>
        </div>
      , document.body)}

      {/* What did you get done? */}
      {asking && mounted && createPortal(
        <div className={`${poppins.className} fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center`} style={sheetArea} onClick={() => chooseService(service ?? "")}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="svc-title"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85%] w-full max-w-[25rem] overflow-y-auto rounded-t-[28px] bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl sm:rounded-[28px] sm:pt-5"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" aria-hidden />
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="svc-title" className="text-[18px] font-semibold tracking-[-0.01em] text-slate-900">{ask}</h2>
                <p className="mt-0.5 text-[13px] text-slate-500">{question?.trim() ? "We'll suggest a review that fits." : "We'll suggest a review about it."}</p>
              </div>
              <button
                type="button"
                onClick={() => chooseService(service ?? "")}
                aria-label="Close"
                className="-mr-1 flex size-9 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {services.map((sv) => (
                <button
                  key={sv}
                  type="button"
                  onClick={() => chooseService(sv)}
                  aria-pressed={service === sv}
                  className={`flex min-h-[48px] items-center justify-center rounded-full px-3 py-2.5 text-center text-[14px] font-medium leading-snug transition-colors ${
                    service === sv ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-800 hover:bg-slate-200 active:bg-slate-200"
                  }`}
                >
                  {sv}
                </button>
              ))}
            </div>
            {typing ? (
              <form
                className="mt-2 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  chooseService(typed.trim().slice(0, 40));
                }}
              >
                <label htmlFor="svc-own" className="sr-only">{ask}</label>
                <input
                  id="svc-own"
                  autoFocus
                  value={typed}
                  maxLength={40}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder={question?.trim() ? "Type your own" : "e.g. Hinge repair"}
                  className="h-12 min-w-0 flex-1 rounded-full bg-slate-100 px-4 text-[16px] text-slate-900 outline-none ring-[#0284C7] placeholder:text-slate-400 focus:bg-white focus:ring-2"
                />
                <button type="submit" className="h-12 shrink-0 rounded-full bg-slate-900 px-5 text-[14px] font-semibold text-white">
                  {typed.trim() ? "Show" : "Skip"}
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setTyping(true)}
                className={`mt-2 flex h-12 w-full items-center justify-center rounded-full text-[14px] font-medium ring-1 transition-colors ${
                  service !== null && service !== "" && !services.includes(service)
                    ? "bg-slate-900 text-white ring-slate-900"
                    : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300"
                }`}
              >
                Something else
              </button>
            )}
          </div>
        </div>
      , document.body)}

      {/* Pinned action */}
      {rating > 0 && mounted && createPortal(
        <div className={`${poppins.className} fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/70 bg-white/90 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur`}>
          <div className="mx-auto max-w-[25rem]">
            <button
              type="button"
              onClick={copyAndGo}
              disabled={!ready || copied}
              className={`flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-base font-semibold text-white transition-colors ${
                copied ? "bg-emerald-600" : ready ? "bg-slate-900 hover:bg-slate-800" : "bg-slate-300"
              }`}
            >
              {copied ? (
                <>
                  <Check size={20} /> Copied, opening Google
                </>
              ) : ready ? (
                "Copy and post on Google"
              ) : (
                "Pick a review above"
              )}
            </button>
            {copied ? (
              <p className="mt-2 text-center text-sm font-semibold text-slate-900">
                On Google: tap the stars, then hold the review box and tap <span className="text-emerald-700">Paste</span>.
              </p>
            ) : (
              <p className="mt-2 text-center text-xs text-slate-500">Your review is copied, then Google opens. Paste it there and press Post.</p>
            )}
          </div>
        </div>
      , document.body)}
    </div>
  );
}

function Editor({
  refEl,
  value,
  onChange,
  placeholder,
}: {
  refEl: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="rounded-2xl bg-sky-50 px-4 pb-2 pt-3.5 ring-2 ring-[#0284C7]">
      <label htmlFor="review-text" className="sr-only">
        Your review
      </label>
      <textarea
        id="review-text"
        ref={refEl}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        placeholder={placeholder}
        className="block w-full resize-none overflow-hidden bg-transparent text-[16px] leading-relaxed text-slate-900 outline-none placeholder:text-slate-400"
      />
      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-[#0369A1]">
        <PenLine size={11} /> Tap to change anything
      </p>
    </div>
  );
}
