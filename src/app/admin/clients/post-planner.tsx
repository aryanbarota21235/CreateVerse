"use client";

import { useState } from "react";
import { ImagePlus, Sparkles, X } from "lucide-react";
import { FIELD, LABEL, PRIMARY } from "@/lib/reviews/look";
import { MAX_AI_POSTS, POST_GAPS, POST_KIND_NAME, POST_TEXT_LENGTH, type PostKind } from "@/lib/reviews/posts-types";
import { todayIST } from "@/lib/reviews/types";
import { OUTLINE } from "./parts";

export type Photo = { full: string; thumb: string; byAi?: boolean };

/** Shrinks a chosen photo in the browser to a JPEG no wider or taller than `max`. */
async function toJpeg(file: File, max: number, quality: number) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { url: canvas.toDataURL("image/jpeg", quality), width: bitmap.width, height: bitmap.height };
}

/** A photo ready to send, or a sentence saying why it can't be used. */
export async function readPhoto(file: File | Blob): Promise<Photo | string> {
  try {
    const full = await toJpeg(file as File, 1600, 0.85);
    if (full.width < 400 || full.height < 300) return "is too small (it needs at least 400 x 300)";
    return { full: full.url, thumb: (await toJpeg(file as File, 240, 0.7)).url };
  } catch {
    return "could not be opened as a photo";
  }
}

const GAP_WORDS: Record<number, string> = { 1: "Every day", 2: "Every 2 days", 3: "Every 3 days", 7: "Once a week" };
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const dayName = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

type Card = { kind: PostKind; text: string; byAi: boolean; photo: Photo | null; working: "" | "text" | "picture"; problem: string };

type Props = {
  api: (path?: string) => string;
  kinds: readonly PostKind[];
  textHint: string;
  aiConfigured: boolean;
  pictureAi: boolean;
  paidUp: boolean;
  /** Date of the last post already scheduled, so a new plan can start after it. */
  lastScheduled?: string;
  /** After saving: `all` is false when some cards could not be saved and stay on the planner. */
  onDone: (message: string, all: boolean) => void;
};

/**
 * "Plan posts": pick a start date, how many and how often, and every date gets a card.
 * Write or paste each text yourself, or press AI on a card (or "Fill empty ones with AI");
 * add a photo where you want one. "Schedule" saves them all.
 */
export default function PostPlanner({ api, kinds, textHint, aiConfigured, pictureAi, paidUp, lastScheduled, onDone }: Props) {
  const firstFree = lastScheduled && lastScheduled >= todayIST() ? addDays(lastScheduled, 1) : todayIST();
  const [start, setStart] = useState(firstFree);
  const [count, setCount] = useState(1);
  const [gap, setGap] = useState(1);
  const [topic, setTopic] = useState("");
  const blank = (): Card => ({ kind: kinds.includes("text") ? "text" : kinds[0], text: "", byAi: false, photo: null, working: "", problem: "" });
  const [cards, setCards] = useState<Card[]>([blank()]);
  const [filling, setFilling] = useState(false);
  const [saving, setSaving] = useState("");
  const [problem, setProblem] = useState("");

  const dates = cards.map((_, i) => addDays(start, i * gap));
  const set = (i: number, patch: Partial<Card>) => setCards((list) => list.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const resize = (n: number) => {
    setCount(n);
    setCards((list) => Array.from({ length: n }, (_, i) => list[i] ?? blank()));
  };
  const wantsText = (c: Card) => c.kind !== "photo";
  const wantsPhoto = (c: Card) => c.kind !== "text";
  const empty = (c: Card) => !c.text.trim() && !c.photo;
  const ready = (c: Card) => (!wantsText(c) || Boolean(c.text.trim())) && (!wantsPhoto(c) || Boolean(c.photo));

  async function call(path: string, body: unknown) {
    const response = await fetch(api(path), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Something went wrong. Try again.");
    return data as Record<string, unknown>;
  }

  async function writeOne(i: number) {
    set(i, { working: "text", problem: "" });
    try {
      const data = await call("/caption", { note: topic });
      set(i, { text: String(data.text ?? ""), byAi: true, working: "" });
    } catch (e) {
      set(i, { working: "", problem: e instanceof Error ? e.message : "AI could not write it." });
    }
  }

  async function fillEmpty() {
    const todo = cards.map((c, i) => i).filter((i) => wantsText(cards[i]) && !cards[i].text.trim());
    if (!todo.length) return;
    setFilling(true);
    setProblem("");
    try {
      const data = await call("/ai", { draftOnly: true, dates: todo.map((i) => dates[i]), note: topic });
      const texts = (data.texts as string[]) ?? [];
      setCards((list) => list.map((c, i) => {
        const at = todo.indexOf(i);
        return at >= 0 && texts[at] ? { ...c, text: texts[at], byAi: true, problem: "" } : c;
      }));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "AI could not write them.");
    } finally {
      setFilling(false);
    }
  }

  async function choosePhoto(i: number, file?: File) {
    if (!file) return;
    const result = await readPhoto(file);
    if (typeof result === "string") set(i, { problem: `That photo ${result}. Choose another one.` });
    else set(i, { photo: result, problem: "" });
  }

  async function aiPicture(i: number) {
    set(i, { working: "picture", problem: "" });
    try {
      const data = await call("/picture", { idea: cards[i].text.trim().slice(0, 300) || topic });
      const blob = await fetch(String(data.image)).then((r) => r.blob());
      const made = await readPhoto(blob);
      if (typeof made === "string") throw new Error(`The AI picture ${made}. Try again.`);
      set(i, { photo: { ...made, byAi: true }, working: "" });
    } catch (e) {
      set(i, { working: "", problem: e instanceof Error ? e.message : "AI could not make the picture." });
    }
  }

  async function scheduleAll() {
    setProblem("");
    const todo = cards.map((c, i) => i).filter((i) => !empty(cards[i]));
    const half = todo.filter((i) => !ready(cards[i]));
    if (!todo.length) { setProblem("Write at least one post first."); return; }
    if (half.length) {
      setProblem(`Finish ${half.map((i) => dayName(dates[i])).join(", ")}: ${half.length === 1 ? "it needs" : "they need"} ${wantsPhoto(cards[half[0]]) && !cards[half[0]].photo ? "a photo" : "text"}, or pick another kind.`);
      return;
    }
    let saved = 0;
    const failed: string[] = [];
    const savedCards = new Set<number>();
    for (const [n, i] of todo.entries()) {
      setSaving(`Saving ${n + 1} of ${todo.length}…`);
      const c = cards[i];
      try {
        await call("", {
          date: dates[i], text: wantsText(c) ? c.text : "", writtenBy: wantsText(c) && c.byAi ? "ai" : "admin",
          ...(wantsPhoto(c) && c.photo ? { photo: c.photo.full, thumb: c.photo.thumb, aiPicture: Boolean(c.photo.byAi) } : {}),
        });
        saved++;
        savedCards.add(i);
      } catch (e) {
        const why = e instanceof Error ? e.message : "not saved";
        failed.push(dayName(dates[i]));
        set(i, { problem: `Not saved: ${why}` });
      }
    }
    setSaving("");
    // Saved cards are emptied; the ones that failed keep their text and photo to fix and try again.
    setCards((list) => list.map((c, i) => (savedCards.has(i) ? blank() : c)));
    if (failed.length) setProblem(`${failed.join(", ")} not saved. See the note on ${failed.length === 1 ? "that card" : "those cards"}, fix it and press Schedule again.`);
    if (saved) {
      if (!failed.length) { setCards([blank()]); setCount(1); }
      onDone(`${saved} ${saved === 1 ? "post" : "posts"} scheduled. Each goes out by itself at about 10 a.m. on its date.${paidUp ? "" : " Record a payment first, or they will wait."}`, !failed.length);
    }
  }

  const filled = cards.filter((c) => !empty(c)).length;

  return (
    <div className="space-y-3">
      <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-[#102A43]/[0.08]">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="plan-start" className={LABEL}>First post on</label>
            <input id="plan-start" type="date" className={FIELD} min={todayIST()} value={start} onChange={(e) => e.target.value && setStart(e.target.value)} />
          </div>
          <div>
            <label htmlFor="plan-count" className={LABEL}>How many posts</label>
            <select id="plan-count" className={FIELD} value={count} onChange={(e) => resize(Number(e.target.value))}>
              {Array.from({ length: MAX_AI_POSTS }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="plan-gap" className={LABEL}>How often</label>
            <select id="plan-gap" className={FIELD} value={gap} disabled={count === 1} onChange={(e) => setGap(Number(e.target.value))}>
              {POST_GAPS.map((g) => <option key={g} value={g}>{GAP_WORDS[g]}</option>)}
            </select>
          </div>
        </div>
        {aiConfigured && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-56 flex-1">
              <label htmlFor="plan-topic" className={LABEL}>For AI: what should the posts be about? (optional)</label>
              <input id="plan-topic" className={FIELD} maxLength={400} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Example: GST registration, new year offer till 31 Jan" />
            </div>
            <button type="button" className={OUTLINE} disabled={filling || Boolean(saving)} onClick={fillEmpty}>
              <Sparkles size={15} /> {filling ? "Writing… up to a minute" : "Fill empty ones with AI"}
            </button>
          </div>
        )}
        <p className="text-xs text-slate-500">Write or paste each post yourself (ChatGPT text is fine), or let AI write it. You can edit every text before scheduling. {textHint}</p>
      </section>

      <ol className="space-y-2.5">
        {cards.map((c, i) => (
          <li key={i} className="rounded-2xl bg-white p-3.5 ring-1 ring-[#102A43]/[0.08]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[#102A43]">{dayName(dates[i])}</span>
              {kinds.length > 1 && (
                <div role="radiogroup" aria-label={`Kind of post for ${dayName(dates[i])}`} className="ml-auto flex flex-wrap gap-1">
                  {kinds.map((k) => (
                    <button key={k} type="button" role="radio" aria-checked={c.kind === k} onClick={() => set(i, { kind: k, problem: "" })}
                      className={`h-7 rounded-full border px-2.5 text-xs font-semibold ${c.kind === k ? "border-accent bg-sky-50 text-accent-dim" : "border-slate-200 bg-white text-slate-500 hover:border-slate-300"}`}>
                      {POST_KIND_NAME[k]}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-2 flex gap-3">
              {wantsPhoto(c) && (
                <div className="w-24 shrink-0 space-y-1">
                  {c.photo ? (
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={c.photo.thumb} alt="" className="h-24 w-24 rounded-xl object-cover ring-1 ring-slate-200" />
                      <button type="button" aria-label="Remove photo" onClick={() => set(i, { photo: null })} className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-white/90 text-slate-600 shadow hover:text-rose-700"><X size={13} /></button>
                    </div>
                  ) : (
                    <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 text-xs font-semibold text-slate-500 hover:border-accent hover:text-accent-dim">
                      <ImagePlus size={18} /> Add photo
                      <input type="file" accept="image/*" className="sr-only" onChange={(e) => choosePhoto(i, e.target.files?.[0])} />
                    </label>
                  )}
                  {pictureAi && !c.photo && (
                    <button type="button" className="w-full text-[11px] font-semibold text-accent-dim hover:underline disabled:opacity-50" disabled={c.working !== ""} onClick={() => aiPicture(i)}>
                      {c.working === "picture" ? "Making…" : "or AI picture"}
                    </button>
                  )}
                </div>
              )}
              {wantsText(c) && (
                <div className="min-w-0 flex-1">
                  <textarea aria-label={`Post text for ${dayName(dates[i])}`} rows={3} className={FIELD} maxLength={POST_TEXT_LENGTH} value={c.text}
                    placeholder="Write or paste the post here."
                    onChange={(e) => set(i, { text: e.target.value, byAi: e.target.value ? c.byAi : false })} />
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">{c.text.length}/{POST_TEXT_LENGTH}</span>
                    {aiConfigured && (
                      <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-accent-dim hover:underline disabled:opacity-50" disabled={c.working !== "" || filling} onClick={() => writeOne(i)}>
                        <Sparkles size={13} /> {c.working === "text" ? "Writing…" : c.text ? "Rewrite with AI" : "Write with AI"}
                      </button>
                    )}
                  </div>
                </div>
              )}
              {!wantsText(c) && <p className="self-center text-xs text-slate-500">Photo only, no text.</p>}
            </div>
            {c.problem && <p className="mt-1.5 text-xs font-medium text-rose-700">{c.problem}</p>}
          </li>
        ))}
      </ol>

      {problem && <p className="text-sm font-medium text-rose-700">{problem}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={PRIMARY} disabled={Boolean(saving) || filling || !filled} onClick={scheduleAll}>
          {saving || (filled ? `Schedule ${filled} ${filled === 1 ? "post" : "posts"}` : "Schedule")}
        </button>
        <span className="text-xs text-slate-500">Empty cards are left out.</span>
      </div>
    </div>
  );
}
