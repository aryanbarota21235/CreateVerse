import { createHash } from "crypto";
import * as db from "@/lib/db";
import { askJson, providers } from "./ai";
import { templateReviews } from "./templates";
import { FAMILY_OF, libraryReviews } from "./library";
import { librarySets } from "@/lib/review-library";
import { getCategory, keywordsFor } from "@/lib/categories";
import { DEFAULT_PICK_QUESTION, hasReviewQr, isAllIndia, type ReviewBusiness } from "./types";

/*
 * Review suggestions, saved per business, star rating and language ("pools").
 *
 * - A pool holds POOL_SIZE drafts. Each scan shows SHOWN of them at random.
 * - When a customer copies a draft to Google it is marked used: removed from the pool and its
 *   fingerprint remembered, so the same text is never offered again for that business and every
 *   posted review stays unique. When fewer than LOW are left, the pool is topped up.
 * - Writers, in order: AI (free-tier providers, see ai.ts), then the hand-written library
 *   (Admin -> Backup reviews, English), then the phrase-bank templates (templates.ts, other languages).
 * - The team can edit a pool in the admin ("manual"); manual pools are never rewritten,
 *   only topped up when they run low.
 */

const POOL_SIZE = 10;
const SHOWN = 4;
const LOW = 6;
const MAX_USED = 1000;
const RETRY_FALLBACK_POOL_MS = 30 * 60_000;
/** Longest the AI may take for one set of drafts before the backup reviews are used. */
const AI_BUDGET_MS = 20_000;

interface SuggestionPool {
  id: string;
  createdAt: string;
  businessId: string;
  rating: number;
  language: string;
  fingerprint: string;
  /** Who wrote the drafts: an AI provider name, "Library", "Templates" or "Manual" */
  source: string;
  reviews: string[];
  /** Fingerprints of drafts already posted by customers */
  used?: string[];
  /** Edited by the team in the admin: never rewritten automatically */
  manual?: boolean;
  /** The service the customer picked ("SSD upgrade"); empty for the general pool */
  service?: string;
}

/** Same text (ignoring case, spacing and punctuation) gives the same fingerprint. */
/**
 * Fills placeholders the team can write in their own reviews (and the library uses):
 * {name} {city} {keyword} (or {kw}) {thing} (one of the highlights). A sentence whose
 * placeholder has no value for this client (say, no city yet) is left out, so nothing reads
 * like "Best sweet shop in."; if every sentence would go, the text is kept with the gaps closed.
 */
/**
 * A business with its category's settings folded in: `keyword` becomes the effective comma list
 * (the client's own keywords, else the category's), plus the category's hint and library type.
 */
export type WithCategory = ReviewBusiness & { catHint: string; catLibrary: string; serviceList: string[] };

const commaList = (v: string | undefined) => [...new Set((v ?? "").split(",").map((x) => x.trim()).filter(Boolean))];

export async function withCategory(b: ReviewBusiness): Promise<WithCategory> {
  if ("catHint" in b) return b as WithCategory;
  const cat = await getCategory(b.category).catch(() => null);
  const own = commaList(b.services);
  return {
    ...b,
    keyword: keywordsFor(b.keyword, cat, b.category).join(", "),
    catHint: cat?.hint ?? "",
    catLibrary: cat?.library ?? "",
    serviceList: own.length ? own : commaList(cat?.services),
  };
}

/** The services a customer can pick on the review page (the client's own, else the category's). */
export async function servicesFor(raw: ReviewBusiness): Promise<string[]> {
  return (await withCategory(raw)).serviceList;
}

const keywordList = (k: string) => k.split(",").map((x) => x.trim()).filter(Boolean);

/**
 * The place a customer of an all-India client typed on the review page ("Kurukshetra"), cleaned
 * to a short name. Empty when they skipped it.
 */
export function cleanPlace(v: unknown): string {
  if (typeof v !== "string") return "";
  const t = v.replace(/[^\p{L}\p{M} .'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  return t.replace(/(^|\s)(\p{Ll})/gu, (_, sp: string, c: string) => sp + c.toUpperCase());
}

/** For an all-India client, drafts keep a {city} slot that this fills (the customer's city, else "India"). */
export const KEEP_CITY = "{city}";

export function render(b: Pick<ReviewBusiness, "name" | "city" | "keyword" | "highlights">, text: string, place = ""): string {
  if (!text.includes("{")) return text;
  const things = b.highlights.split(",").map((h) => h.trim()).filter(Boolean);
  const kws = keywordList(b.keyword);
  const kw = kws[Math.floor(Math.random() * kws.length)] ?? "";
  const values: Record<string, string> = {
    name: b.name.trim(),
    city: isAllIndia(b.city) ? place || "India" : b.city.trim(),
    keyword: kw,
    kw,
    thing: things[Math.floor(Math.random() * things.length)] ?? "",
  };
  const fill = (t: string) => t.replace(/\{(\w+)\}/g, (_, k: string) => values[k.toLowerCase()] ?? "");
  const complete = (t: string) => [...t.matchAll(/\{(\w+)\}/g)].every((m) => values[m[1].toLowerCase()]);
  const sentences = text.match(/[^.!?।]+[.!?।]*\s*/g) ?? [text];
  const kept = sentences.filter(complete);
  const out = kept.length ? kept.join("") : sentences.join("");
  return fill(out).replace(/\s{2,}/g, " ").replace(/\s+([.,!?।])/g, "$1").trim();
}

export const textHash = (t: string) =>
  createHash("sha1").update(t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()).digest("hex").slice(0, 12);

const TONE: Record<number, string> = {
  5: `Delighted customer. Warm, specific about what they got, and they'd recommend it to others.
Good: "Got my root canal done here and honestly it was painless. The doctor explained every step before starting, so I wasn't nervous at all. The clinic is very clean and the staff are polite. I've already sent my family here."
Good: "Since they started our ads, we're getting a lot more enquiries and calls every week. More people in the city know about our brand now and the business has really grown. The team understands what we need and always replies quickly."`,
  4: `Happy customer. Clearly positive with details, plus one small thing that could be a bit better, said kindly.
Good: "Food was really tasty and came out hot and quick, the paneer dishes especially. Staff were friendly and the place was clean. Parking is a little tight on weekends, but we'll definitely come back with family."`,
  3: `Average experience. One or two things were fine AND one thing clearly needs to improve. Neutral and fair, neither praising nor complaining hard.
Good: "The haircut itself was fine and the stylist was polite. But I had to wait quite long even after booking an appointment, and nobody told me why. Okay overall, hope they manage time better."`,
  2: `Disappointed customer. The main message is what went wrong, with a little detail. At most one short polite remark about something that was okay. No praise words.
Good: "Food came cold and we had to remind them twice for water. The taste was also not like before. Staff were polite, but the service really needs work."`,
  1: `Unhappy customer. This was a bad experience. Clearly say what went wrong, in general terms, and that it needs to improve. Calm and polite, never abusive, but NO praise at all: never "good", "great", "excellent", "recommend" or "will come again".
Good: "Not a good experience this time. We didn't get the results we expected and replies were very slow whenever we asked for an update. Hope they improve their service."
Good: "The food was not fresh and service was very slow. We waited a long time and nobody checked on us. Disappointed with this visit."`,
};


// What the customer got out of it, most important first. Reviews should be mostly about the first items.
// What customers of each kind of business care about now lives with the categories
// (src/lib/categories.ts, editable in the admin).


// Stiff, generic or salesy wording that real customers don't write. Drafts using these are dropped.
const STIFF = /\d|\b(reports?|metrics|onboarding|paperwork|invoice|KPIs?)\b|\b(a|one|two|three|four|five|six|few|couple of|first|second|third|next) (day|week|month|hour|minute)s?\b|\b(doubled|tripled|overnight|within (a|one) (day|week))\b|\b(our|my) (bakery|shop|store|restaurant|clinic|salon|product|brand new)\b|\b(dashboard|reporting|transparency|deliverables?|synergy|top[- ]class|top[- ]notch|exceptional|impeccable|seamless|commendable|utmost|second to none|state[- ]of[- ]the[- ]art|one[- ]stop|hassle[- ]free experience|wonderful experience|I am (very )?(much )?impressed|kudos)\b/i;

// Low ratings must not read as praise: drafts with these words are thrown away for 1 and 2 stars.
const PRAISE = /\b(excellent|amazing|awesome|outstanding|fantastic|wonderful|superb|perfect|great|best|loved|lovely|highly recommend|recommend|top class|will (definitely )?(come|visit) again|badhiya|shandaar|lajawab|zabardast|kamaal)\b|बहुत अच्छ|बढ़िया|शानदार|लाजवाब|बेहतरीन|ज़बरदस्त|ਬਹੁਤ ਵਧੀਆ|ਸ਼ਾਨਦਾਰ/i;

const SYSTEM = `You write Google review drafts for customers of a business in India: a local shop or clinic, or a service people use online. A real customer picks one, may edit it, and posts it under their own name, so every draft must sound like that customer wrote it on their phone.

How real reviews sound:
- Plain, everyday words. Like telling a friend. Indian English is fine ("very nice", "got it done", "they replied fast").
- About the customer's own visit: what they came for, what happened, how they felt, and whether they'd come back or recommend it. Concrete, not generic praise.
- Proper, detailed reviews: most drafts 3-5 sentences (45-90 words), a few 2-3 sentences (25-45 words). Never longer than 110 words. Cover two or three different things the customer noticed.
- Each draft has a different angle (a different thing they noticed) and starts with different words. Don't start most of them with the business name.
- At most one exclamation mark per draft. No emojis, no hashtags, no ALL CAPS.

- Focus on what the customer got out of it (see "What matters to customers" in the request). Most drafts should be about the first things listed there.
- Keep it general enough that ANY real customer of this business could post it truthfully.
- When the request has a brief from the business ("What these reviews should say"), follow it: it says who the reviewers are and what they talk about, and it comes before the usual topics.

Never:
- Numbers of any kind: no follower counts, percentages, prices, days, weeks, months, hours, minutes. Say "quickly", "soon", "a lot more" instead.
- The customer's own business type or product (don't say "our bakery", "my shop", "our new product"). Say "our business", "my business" at most.
- Made-up specific incidents (a late meeting, spelling mistakes, a missed Friday deadline, a named staff member). Low ratings complain about general things: slow replies, expectations not met, results not coming, service needs to improve.
- Office or marketing words: reporting, transparency, deliverables, dashboard, strategy execution, top class, exceptional, seamless, impeccable, commendable, "I am impressed", "wonderful experience".
- Awards, guarantees, or mentioning AI, stars, ratings, or that this is a draft.
- "Best", "number one", "No. 1" or "best ___ in <city>" claims: real customers rarely write them, and Google removes reviews that repeat them.

Match the star rating exactly. A low rating must clearly read as a complaint, politely.

Reply with JSON only: {"reviews": ["...", "..."]}`;

// Languages that need a word of explanation; any other is written "in <language>, in its usual script".
const LANGUAGE_NOTE: Record<string, string> = {
  English: "Simple Indian English",
  Hinglish: "Hinglish: Hindi written in Roman (English) letters, mixed with English words, the way people text in North India",
  Hindi: "Hindi in Devanagari script",
  Haryanvi: "Haryanvi, written in Devanagari script, the way people speak in Haryana",
  Punjabi: "Punjabi in Gurmukhi script",
  Urdu: "Urdu in Nastaliq (Urdu) script",
};
const languageNote = (l: string) => LANGUAGE_NOTE[l] ?? `${l}, in its usual script`;

function fingerprint(b: WithCategory) {
  // Bumped whenever the writing rules change, so saved pools are rewritten
  // ("v9": written by Gemini, per-service suggestions).
  // ("v10": the team's brief and per-pick notes, all-India clients; "v11": drafts keep the chosen
  // language even when those notes are in English).
  const notes = JSON.stringify(Object.entries(b.serviceNotes ?? {}).sort());
  return createHash("sha1").update(["v12", b.name, b.category, b.highlights, b.keyword, b.city, b.catHint, b.reviewBrief ?? "", notes, b.pickQuestion ?? ""].join("|")).digest("hex").slice(0, 16);
}

/**
 * Local search: good reviews name what the business is and where, the way people search
 * ("a good sweet shop in Karnal"), in only a few drafts: the same "best X in city" line on many reviews
 * gets them removed by Google's spam filter. Google reads review text, so this still helps the listing show up for
 * those searches. Most 5-star drafts and about half the 4-star ones use it, with varied wording.
 */
function seoLine(b: WithCategory, rating: number, service = ""): string | null {
  if (rating < 4) return null;
  // A pick with its own note is who the customer is ("Property broker"), not a service to search
  // for: the search wording then uses what the business is, like the general drafts.
  if (service && noteFor(b, service)) service = "";
  if (service) {
    const where = whereOf(b);
    const share = rating === 5 ? "about 2 of the drafts" : "at most 1 of the drafts";
    const s = /^[A-Z][a-z]/.test(service) ? service[0].toLowerCase() + service.slice(1) : service;
    return [
      `Place wording: in ${share}, mention naturally what they came for${where ? ` and the city (${where})` : ""}, the way a person says it, not the way an advert does. The other drafts don't.`,
      where
        ? `Vary it, e.g. "if you need ${s} in ${where}, go here", "got my ${s} done here in ${where}". Never "best ${s} in ${where}" or "number one": the same "best X in city" line on many reviews looks planted to Google and gets them removed.`
        : `Vary it, e.g. "if you need ${s}, go here". Never "best ${s}" or "number one".`,
    ].join("\n");
  }
  const kws = keywordList(b.keyword);
  const where = whereOf(b);
  if (!where && !kws.length) return null;
  const what = kws.length ? kws.join(" / ") : `(a plain everyday name for this kind of business, like "sweet shop" or "dental clinic")`;
  const share = rating === 5 ? "about 2 of the drafts" : "at most 1 of the drafts";
  const k = kws[0] ?? "sweet shop";
  return [
    `Place wording: in ${share}, mention naturally what kind of place this is${where ? " and the city" : ""}, the way a person says it, not the way an advert does. The other drafts don't.`,
    `Keywords (use a different one across drafts): ${what}.${where ? ` City: ${where}.` : ""}`,
    where
      ? `Vary it, e.g. "if you're looking for a good ${k} in ${where}, go here", "a good ${k} in ${where}". Never "best ${k} in ${where}", "one of the best" or "number one": the same "best X in city" line on many reviews looks planted to Google and gets them removed. No made-up landmarks or areas.`
      : `Vary it, e.g. "a good ${k}", "if you need a ${k}, go here". Never "best" or "number one".`,
  ].join("\n");
}

/** The city the drafts name: an all-India client's drafts carry the {city} slot instead. */
const whereOf = (b: Pick<ReviewBusiness, "city">) => (isAllIndia(b.city) ? KEEP_CITY : b.city.trim());

/** The team's note for one pick, if it has one. */
const noteFor = (b: Pick<ReviewBusiness, "serviceNotes">, service: string) => (service ? (b.serviceNotes?.[service] ?? "").trim() : "");

/** The brief and pick lines of the request: who the reviewer is and what the reviews should say. */
function briefLines(b: WithCategory, rating: number, service: string): (string | null)[] {
  const brief = (b.reviewBrief ?? "").trim();
  const note = noteFor(b, service);
  const question = (b.pickQuestion ?? "").trim() || DEFAULT_PICK_QUESTION;
  const low = rating <= 3;
  const lowRule = low
    ? `At ${rating} star${rating === 1 ? "" : "s"}, use it only for who the reviewer is and what they used. How it went follows the star rating, not the brief: no praise, no "good results".`
    : null;
  const out: (string | null)[] = [];
  if (note) {
    out.push(`On the review page the customer was asked "${question}" and picked "${service}".`);
    out.push(`What reviews from a "${service}" should say (the business's own words, follow this): ${note}`);
    if (brief) out.push(`General brief for all customers (use only what fits a "${service}"; where it talks about a different kind of customer, leave that out): ${brief}`);
    if (lowRule) out.push(lowRule);
    return out;
  }
  if (brief) out.push(`What these reviews should say (the business's own words, follow this): ${brief}`);
  if (service) {
    out.push(
      question === DEFAULT_PICK_QUESTION
        ? `The customer came for: ${service}. Every draft is about this ${service}: what the problem or need was and how it went (in general terms, no made-up details). Mention "${service}" or a natural way of saying it.`
        : `On the review page the customer was asked "${question}" and picked "${service}". Every draft is written by that kind of customer, about what they used it for.`,
    );
    if (brief) out.push(`Use only the parts of the brief that fit this customer's pick.`);
  }
  if (brief && lowRule) out.push(lowRule);
  return out;
}

async function writeDrafts(
  b: WithCategory,
  rating: number,
  language: string,
  count: number,
  avoid: Set<string>,
  service = "",
): Promise<{ reviews: string[]; source: string }> {
  const prompt = [
    `Business: ${b.name}`,
    `Category: ${b.category}`,
    isAllIndia(b.city)
      ? `Area: all over India (the business works online). The customer's own city is not known yet: wherever a city goes, write exactly ${KEEP_CITY} (it is filled in with the city the customer types). Never name any real city.`
      : b.city ? `City: ${b.city}` : null,
    b.catHint ? `What matters to customers, most important first: ${b.catHint}` : null,
    b.highlights
      ? rating <= 3
        ? `This business's main services (topics only, not things to praise at this rating): ${b.highlights}`
        : `This business is known for (mention some of these naturally): ${b.highlights}`
      : null,
    ...briefLines(b, rating, service),
    `Language: ${languageNote(language)}`,
    seoLine(b, rating, service),
    "",
    `Star rating: ${rating} of 5 stars.`,
    `Tone: ${TONE[rating]}`,
    "",
    // The team's notes are usually in English: they say what to write about, not which language.
    b.reviewBrief?.trim() || noteFor(b, service)
      ? `Write ${count} different ${rating}-star review drafts, every one in ${languageNote(language)}. The business's notes above say what to talk about; don't copy their language or wording.`
      : `Write ${count} different ${rating}-star review drafts.`,
  ]
    .filter((l) => l !== null)
    .join("\n");

  const fresh = (r: string) => !avoid.has(textHash(r));
  // Drafts that break the rules are dropped, so a reply can come back short. A second try only
  // if fewer than SHOWN survive (each try costs tokens); the good drafts from both are kept.
  const keep = (r: string) => !STIFF.test(r) && (rating > 2 || !PRAISE.test(r)) && fresh(r);
  const good: string[] = [];
  let provider = "";
  // A customer is waiting on the page: when the AI is slow or busy, stop after AI_BUDGET_MS and use
  // the backup reviews, well before the hosting cuts the request off (which shows "failed").
  const deadline = Date.now() + AI_BUDGET_MS;
  for (let attempt = 0; attempt < 2 && good.length < Math.min(SHOWN, count) && deadline - Date.now() > 5_000; attempt++) {
    const ai = await askJson(SYSTEM, prompt, (v) => {
      const list = (v as { reviews?: unknown })?.reviews;
      if (!Array.isArray(list)) return null;
      return list.filter((r): r is string => typeof r === "string").map((r) => r.trim()).filter((r) => r.length > 10 && r.length < 500);
    }, undefined, deadline);
    if (!ai) break;
    provider = ai.provider;
    for (const r of ai.value) if (keep(r) && !good.some((g) => textHash(g) === textHash(r))) good.push(r);
  }
  if (good.length >= Math.min(SHOWN, count)) return { reviews: good.slice(0, count), source: provider };

  // No AI: the hand-written library (English), topped up with phrase-bank templates.
  const out: string[] = [];
  const add = (list: string[]) => {
    for (const r of list.sort(() => Math.random() - 0.5)) {
      if (out.length >= count) break;
      if (fresh(r) && !out.some((o) => textHash(o) === textHash(r))) out.push(r);
    }
  };
  // "Got my SSD upgrade done here" fits services, not kinds of people ("Property broker"): no opener
  // when the pick has its own line or the team asks their own question ("You are a…").
  const opener = service && !noteFor(b, service) && !(b.pickQuestion ?? "").trim();
  // All-India clients: the backup writers put the {city} slot where a city goes.
  const bb = isAllIndia(b.city) ? { ...b, city: KEEP_CITY } : b;
  if (language === "English") {
    if (opener) {
      // About one service: general lines (the category's lines may name other repairs or dishes)
      // after a first sentence about the service, which carries the "best ..." wording.
      const lib = libraryReviews({ ...bb, keyword: "" }, rating, await librarySets("general"));
      add(lib.map((r) => `${serviceOpener(service, rating, bb.city)} ${r}`));
    } else {
      add(libraryReviews(bb, rating, await librarySets(b.catLibrary || FAMILY_OF[b.category] || "general")));
    }
  }
  const fromLibrary = out.length;
  if (out.length < count) {
    const t = templateReviews({ ...bb, language }, rating, count * 2);
    add(opener && language === "English" ? t.map((r) => `${serviceOpener(service, rating, bb.city)} ${r}`) : t);
  }
  return { reviews: out, source: fromLibrary >= out.length / 2 && fromLibrary > 0 ? "Library" : "Templates" };
}

/** First sentence of a backup review when the customer picked a service. */
function serviceOpener(service: string, rating: number, city: string): string {
  // "Screen replacement" -> "screen replacement", but "SSD upgrade" stays as it is.
  const s = /^[A-Z][a-z]/.test(service) ? service[0].toLowerCase() + service.slice(1) : service;
  const lines =
    rating === 5
      ? city
        ? [`Best place for ${s} in ${city}.`, `Got my ${s} done here, easily the best ${s} in ${city}.`, `If you need ${s} in ${city}, this is the best place.`, `Came here for ${s} and it was done perfectly.`]
        : [`Got my ${s} done here and I'm really happy with it.`, `Came here for ${s} and it was done perfectly.`]
      : rating === 4
        ? [`Got my ${s} done here and it was good.`, `Came here for ${s}.`, ...(city ? [`One of the best places for ${s} in ${city}.`] : [])]
        : [`Came here for ${s}.`, `Got my ${s} done here.`];
  return lines[Math.floor(Math.random() * lines.length)];
}

const isFallback = (source: string) => source === "Templates" || source === "Library";

async function findPool(businessId: string, rating: number, language: string, service = ""): Promise<SuggestionPool | undefined> {
  return (await db.list<SuggestionPool>("suggestions", { businessId })).find(
    (p) => p.rating === rating && (p.language ?? "English") === language && (p.service ?? "") === service,
  );
}

async function savePool(saved: SuggestionPool | undefined, data: Omit<SuggestionPool, "id" | "createdAt">): Promise<SuggestionPool> {
  try {
    if (saved?.id) {
      const updated = await db.update<SuggestionPool>("suggestions", saved.id, data);
      if (updated) return updated;
    }
    return await db.insert<SuggestionPool>("suggestions", data);
  } catch (e) {
    // Couldn't save (e.g. storage not set up): still show the reviews.
    console.error("[reviews] could not save suggestions", e instanceof Error ? e.message : e);
    return { ...data, id: "", createdAt: new Date().toISOString() };
  }
}

async function poolFor(b: WithCategory, rating: number, language: string, service = ""): Promise<SuggestionPool> {
  const fp = fingerprint(b);
  const saved = await findPool(b.id, rating, language, service);
  const stale =
    !saved ||
    saved.reviews.length === 0 ||
    (!saved.manual && saved.fingerprint !== fp) ||
    (!saved.manual && isFallback(saved.source) && providers().length > 0 && Date.now() - Date.parse(saved.createdAt) > RETRY_FALLBACK_POOL_MS);
  if (!stale) {
    if (saved.reviews.length < LOW) return topUp(b, saved);
    return saved;
  }
  const used = saved?.used ?? [];
  const keepManual = saved?.manual ? saved.reviews : [];
  const { reviews, source } = await writeDrafts(b, rating, language, POOL_SIZE - keepManual.length, new Set([...used, ...keepManual.map((r) => textHash(render(b, r)))]), service);
  return savePool(saved, {
    businessId: b.id,
    rating,
    language,
    service,
    fingerprint: fp,
    source: saved?.manual ? "Manual" : source,
    reviews: [...keepManual, ...reviews],
    used,
    manual: saved?.manual ?? false,
  });
}

/** Adds drafts to a pool that is running low. */
async function topUp(b: WithCategory, pool: SuggestionPool): Promise<SuggestionPool> {
  const avoid = new Set([...(pool.used ?? []), ...pool.reviews.map((r) => textHash(render(b, r)))]);
  const { reviews, source } = await writeDrafts(b, pool.rating, pool.language ?? "English", POOL_SIZE - pool.reviews.length, avoid, pool.service ?? "");
  if (!reviews.length) return pool;
  const { id: _i, createdAt: _c, ...rest } = pool;
  void _i;
  void _c;
  return savePool(pool, { ...rest, reviews: [...pool.reviews, ...reviews], source: pool.manual ? "Manual" : source });
}

/**
 * A customer copied `draft` to post on Google: never offer it again for this business, and top
 * the pool up when it runs low. Runs after the response (see /api/reviews/event).
 */
export async function markUsed(raw: ReviewBusiness, rating: number, language: string, draft: string, service = "", place = ""): Promise<void> {
  const b = await withCategory(raw);
  const lang = b.languages.includes(language) ? language : b.languages[0];
  const pool = await findPool(b.id, rating, lang, b.serviceList.includes(service) ? service : "");
  if (!pool) return;
  const h = textHash(draft);
  const used = [...new Set([...(pool.used ?? []), h])].slice(-MAX_USED);
  const reviews = pool.reviews.filter((r) => textHash(render(b, r, place)) !== h);
  const { id: _i, createdAt: _c, ...rest } = pool;
  void _i;
  void _c;
  const saved = await savePool(pool, { ...rest, reviews, used });
  if (reviews.length < LOW) await topUp(b, saved);
}

/** A customer's own words for what they got done, kept to a short plain phrase. */
function cleanTyped(v: string): string {
  return v.replace(/[^\p{L}\p{N}\p{M} &/+.,'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}

/** SHOWN reviews for a customer in `language` (one of the business's), picked from the saved pool. */
export async function suggestReviews(raw: ReviewBusiness, rating: number, language?: string, service = "", place = ""): Promise<string[]> {
  const b = await withCategory(raw);
  const lang = language && b.languages.includes(language) ? language : b.languages[0];
  // Something the customer typed ("Something else"): written fresh for them, not saved.
  const typed = b.serviceList.includes(service) ? "" : cleanTyped(service);
  if (typed) {
    const general = await findPool(b.id, rating, lang);
    const { reviews } = await writeDrafts(b, rating, lang, SHOWN + 2, new Set(general?.used ?? []), typed);
    return pickShown(reviews.map((r) => render(b, r, place)));
  }
  const pool = await poolFor(b, rating, lang, b.serviceList.includes(service) ? service : "");
  return pickShown(pool.reviews.map((r) => render(b, r, place)));
}

/** A random SHOWN, preferring drafts that open differently so the four on screen don't look alike. */
function pickShown(reviews: string[]): string[] {
  const shuffled = [...reviews].sort(() => Math.random() - 0.5);
  const opening = (r: string) => r.split(/\s+/).slice(0, 3).join(" ").toLowerCase();
  const picked: string[] = [];
  const seen = new Set<string>();
  for (const r of shuffled) if (picked.length < SHOWN && !seen.has(opening(r))) (seen.add(opening(r)), picked.push(r));
  for (const r of shuffled) if (picked.length < SHOWN && !picked.includes(r)) picked.push(r);
  return picked;
}

/**
 * Saved, up-to-date pools for a business, by language then star rating. The review page gets
 * these with its HTML, so tapping a star shows suggestions instantly.
 */
export async function savedPools(raw: ReviewBusiness): Promise<Record<string, Record<number, string[]>>> {
  const b = await withCategory(raw);
  const fp = fingerprint(b);
  const out: Record<string, Record<number, string[]>> = {};
  for (const p of await db.list<SuggestionPool>("suggestions", { businessId: b.id })) {
    const lang = p.language ?? "English";
    if (p.service || (!p.manual && p.fingerprint !== fp) || !b.languages.includes(lang) || !p.reviews.length) continue;
    // All-India: the page fills the {city} slot with the city the customer types.
    (out[lang] ??= {})[p.rating] = p.reviews.map((r) => render(b, r, KEEP_CITY));
  }
  return out;
}

/** Writes any missing or outdated pools for the main language, one rating at a time. */
export async function warmPools(raw: ReviewBusiness): Promise<void> {
  if (!hasReviewQr(raw)) return;
  const b = await withCategory(raw);
  // One after another: free AI plans limit tokens per minute, and five at once trips that limit.
  for (const r of [5, 4, 3, 2, 1]) await poolFor(b, r, b.languages[0]).catch(() => null);
}

/**
 * Admin "Prepare reviews": rewrites the main language's pools now (up to 5 AI requests).
 * Pools the team edited by hand are kept. Used drafts stay remembered.
 */
export async function regenerateAll(raw: ReviewBusiness): Promise<Record<number, string>> {
  const b = await withCategory(raw);
  const out: Record<number, string> = {};
  const lang = b.languages[0];
  // Per-service pools are written again the next time a customer picks that service.
  for (const p of await db.list<SuggestionPool>("suggestions", { businessId: b.id })) {
    if (p.service && !p.manual) await db.remove("suggestions", p.id);
  }
  for (const r of [5, 4, 3, 2, 1]) {
    const saved = await findPool(b.id, r, lang);
    if (saved?.manual) {
      out[r] = "Manual";
      continue;
    }
    const used = saved?.used ?? [];
    const { reviews, source } = await writeDrafts(b, r, lang, POOL_SIZE, new Set(used));
    await savePool(saved, { businessId: b.id, rating: r, language: lang, fingerprint: fingerprint(b), source, reviews, used, manual: false });
    out[r] = source;
  }
  return out;
}

/** Where each business's saved reviews came from, for the admin panel. */
export async function poolSources(): Promise<Record<string, string[]>> {
  // Only two small fields: the pools' review texts are not needed here.
  const rows = await db.listFields("suggestions", ["businessId", "source"]);
  const out: Record<string, string[]> = {};
  for (const p of rows) (out[p.businessId] ??= []).push(p.source);
  return out;
}

export interface PoolView {
  rating: number;
  language: string;
  reviews: string[];
  used: number;
  source: string;
  manual: boolean;
}

/** All pools of one business, for the admin's suggestion editor. */
export async function listPools(b: ReviewBusiness): Promise<PoolView[]> {
  const pools = await db.list<SuggestionPool>("suggestions", { businessId: b.id });
  return pools
    .filter((p) => !p.service && b.languages.includes(p.language ?? "English"))
    .map((p) => ({
      rating: p.rating,
      language: p.language ?? "English",
      reviews: p.reviews,
      used: p.used?.length ?? 0,
      source: p.source,
      manual: Boolean(p.manual),
    }));
}

/**
 * The team's own list for one rating and language. Drafts already posted are dropped (so a
 * listing never gets the same text twice); returns how many were dropped.
 */
export async function setPool(raw: ReviewBusiness, rating: number, language: string, reviews: string[]): Promise<{ saved: number; skipped: number }> {
  const b = await withCategory(raw);
  const saved = await findPool(b.id, rating, language);
  const used = new Set(saved?.used ?? []);
  const clean: string[] = [];
  for (const r of reviews.map((x) => x.trim()).filter((x) => x.length > 5)) {
    if (used.has(textHash(render(b, r))) || clean.some((c) => textHash(c) === textHash(r))) continue;
    clean.push(r.slice(0, 600));
  }
  await savePool(saved, {
    businessId: b.id,
    rating,
    language,
    fingerprint: fingerprint(b),
    source: "Manual",
    reviews: clean,
    used: saved?.used ?? [],
    manual: true,
  });
  return { saved: clean.length, skipped: reviews.filter((x) => x.trim().length > 5).length - clean.length };
}
