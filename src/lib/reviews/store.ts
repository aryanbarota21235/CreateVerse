import { randomUUID } from "node:crypto";
import * as db from "@/lib/db";
import { businessType } from "@/lib/categories";
import { disconnectMeta } from "./meta";
import {
  addMonths,
  hasReviewQr,
  hasReviewReplies,
  servicesOfOffering,
  todayIST,
  usesGoogle,
  type ClientOffering,
  type Payment,
  type ReviewBusiness,
  type ReviewBusinessInput,
  type ReviewEventType,
  type ReviewStats,
} from "./types";

/* Review-service records on top of the shared document store (src/lib/db.ts). */

const DEFAULTS: Omit<ReviewBusinessInput, "slug" | "name"> = {
  category: "Other",
  city: "",
  highlights: "",
  keyword: "",
  tagline: "",
  services: "",
  languages: ["English"],
  placeId: "",
  reviewUrl: "",
  sold: ["qr"],
  active: true,
  contactName: "",
  phone: "",
  email: "",
  planId: "",
  paidUntil: "",
  signupId: "",
};

/** Fills fields added after a record was first saved. */
const normalize = (b: ReviewBusiness): ReviewBusiness => {
  const n = { ...DEFAULTS, ...b };
  // Records saved before multi-language support had a single `language`.
  const legacy = (b as unknown as { language?: string }).language;
  if (!b.languages?.length) n.languages = [legacy || "English"];
  // Records saved before Google posts was its own service name one "offering": QR, replies or both.
  if (!b.sold?.length) n.sold = servicesOfOffering((b as unknown as { offering?: ClientOffering }).offering);
  // The per-client "keywords" and "what customers can mention" boxes were removed (Dec 2026): the
  // category's keywords and hint cover both. Older records may still hold values; ignore them.
  n.keyword = "";
  n.highlights = "";
  return n;
};

export async function listBusinesses(): Promise<ReviewBusiness[]> {
  return (await db.list<ReviewBusiness>("businesses")).map(normalize);
}

export async function getBusiness(id: string): Promise<ReviewBusiness | null> {
  const b = await db.get<ReviewBusiness>("businesses", id);
  return b ? normalize(b) : null;
}

export async function getBusinessBySlug(slug: string): Promise<ReviewBusiness | null> {
  const b = await db.findOne<ReviewBusiness>("businesses", { slug });
  return b ? normalize(b) : null;
}

async function assertSlugFree(slug: string, exceptId?: string) {
  const other = await db.findOne<ReviewBusiness>("businesses", { slug });
  if (other && other.id !== exceptId) throw new Error("That QR link name is taken. Pick another.");
  const printed = (await listBusinesses()).find((b) => b.id !== exceptId && b.oldSlugs?.includes(slug));
  if (printed) throw new Error(`That QR link name was used before by ${printed.name} and may be printed. Pick another.`);
}

/** The client whose QR link used to be `slug` (renamed since), if any. */
export async function getBusinessByOldSlug(slug: string): Promise<ReviewBusiness | null> {
  return (await listBusinesses()).find((b) => b.oldSlugs?.includes(slug)) ?? null;
}

export async function createBusiness(input: Partial<ReviewBusinessInput> & { slug: string; name: string }) {
  await assertSlugFree(input.slug);
  if (input.category !== undefined) input = { ...input, category: await businessType(input.category) };
  const replyEnrollmentId = usesGoogle({ sold: input.sold ?? DEFAULTS.sold }) ? randomUUID() : undefined;
  return normalize(await db.insert<ReviewBusiness>("businesses", { ...DEFAULTS, ...input, replyEnrollmentId }));
}

export async function updateBusiness(id: string, patch: Partial<ReviewBusinessInput>) {
  const stored = await db.get<ReviewBusiness>("businesses", id);
  if (!stored) return null;
  if (patch.category !== undefined) patch = { ...patch, category: await businessType(patch.category) };
  const current = normalize(stored);
  const next = { ...current, ...patch };
  if (hasReviewQr(next) && !next.placeId && !next.reviewUrl && (patch.sold !== undefined || patch.placeId !== undefined || patch.reviewUrl !== undefined)) {
    throw new Error("Add the Google Place ID or the Google review link for the QR.");
  }
  // The Google connection belongs to one stretch of using Google: a new one starts when a client
  // comes (back) to Auto-replies or Google posts, and it ends when they have neither.
  if (usesGoogle(current) !== usesGoogle(next)) {
    patch = { ...patch, replyEnrollmentId: randomUUID() };
  }
  if (patch.slug) {
    await assertSlugFree(patch.slug, id);
    // Keep the old QR link working: codes already printed in a shop still point at it.
    if (current.slug !== patch.slug) {
      patch = { ...patch, oldSlugs: [...new Set([...(current.oldSlugs ?? []), current.slug])].filter((s) => s !== patch.slug) };
    }
  }
  const b = await db.update<ReviewBusiness>("businesses", id, patch);
  // Instagram and Facebook dropped: the client's Facebook access is forgotten. Coming back means connecting again.
  if (b && current.sold.includes("social") && !next.sold.includes("social")) await disconnectMeta(id);
  const droppedReplies = hasReviewReplies(current) && !hasReviewReplies(next);
  const leftGoogle = usesGoogle(current) && !usesGoogle(next);
  if (b && current.replyEnrollmentId && (droppedReplies || leftGoogle)) {
    const settings = await db.get<db.Doc & { enrollmentId?: string }>("google-reply-settings", id);
    const mine = settings?.enrollmentId === current.replyEnrollmentId;
    if (leftGoogle) {
      // Nothing uses Google any more: remove the client's Google access and stop replies, but keep the reply
      // wording they chose, so it is still there if they come back. The listing and their approval are
      // cleared: coming back means connecting Google and agreeing again.
      await db.remove("google-reply-connections", id, { field: "enrollmentId", value: current.replyEnrollmentId });
      if (mine) {
        await db.update("google-reply-settings", id, {
          accountId: "", locationId: "", enabledSince: null, approvalAt: null, approvedRatings: null, checkedThrough: null,
          leaseUntil: null, googleConnectionVersion: null, lastError: null, version: randomUUID(),
        } as never);
      }
    } else if (mine) {
      // Replies dropped but Google posts stay: replies stop and the client's approval is cleared, while
      // the Google connection and the chosen listing are kept for the posts.
      await db.update("google-reply-settings", id, {
        enabledSince: null, approvalAt: null, approvedRatings: null, checkedThrough: null, leaseUntil: null, lastError: null, version: randomUUID(),
      } as never);
    }
  }
  return b ? normalize(b) : null;
}

export async function deleteBusiness(id: string) {
  await db.remove("businesses", id);
  await db.remove("google-reply-settings", id);
  await db.remove("google-reply-connections", id);
  await db.removeWhere("google-reply-log", "businessId", id);
  await db.removeWhere("google-posts", "businessId", id);
  await db.removeWhere("meta-connections", "businessId", id);
  await db.removeWhere("google-post-photos", "businessId", id);
  await db.removeWhere("google-photo-library", "businessId", id);
  await db.removeStats(id);
  await db.removeWhere("suggestions", "businessId", id);
}

// ---------- payments ----------

export async function listPayments(businessId?: string): Promise<Payment[]> {
  return db.list<Payment>("payments", businessId ? { businessId } : undefined);
}

/**
 * Records a payment and extends the business's paid-until date by `months`: from the day after
 * the current end if still paid up, otherwise from today.
 */
export async function recordPayment(
  businessId: string,
  p: Pick<Payment, "amountInr" | "method" | "months" | "note"> & { paidOn?: string },
): Promise<{ payment: Payment; business: ReviewBusiness }> {
  const b = await getBusiness(businessId);
  if (!b) throw new Error("Client not found.");
  const today = todayIST();
  const start = b.paidUntil && b.paidUntil >= today ? nextDay(b.paidUntil) : today;
  const paidUntil = addMonths(start, p.months);
  const payment = await db.insert<Payment>("payments", {
    businessId,
    amountInr: p.amountInr,
    method: p.method,
    months: p.months,
    note: p.note,
    paidOn: p.paidOn || today,
  });
  const business = (await updateBusiness(businessId, { paidUntil }))!;
  return { payment, business };
}

function nextDay(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// ---------- scan counters ----------
// One row per business per day (cv_daily_stats), not one row per scan, so storage stays tiny.

export async function logEvent(businessId: string, type: ReviewEventType, rating: number | null) {
  // Stats must never block a customer's review, so a failed write is only logged.
  try {
    const column: db.StatColumn | null =
      type === "copied" ? "copied" : rating && rating >= 1 && rating <= 5 ? (`rated${rating}` as db.StatColumn) : null;
    if (column) await db.bumpStat(businessId, todayIST(), column);
  } catch (e) {
    console.error("[reviews] logEvent failed", e instanceof Error ? e.message : e);
  }
}

export async function statsByBusiness(): Promise<Record<string, ReviewStats>> {
  const out: Record<string, ReviewStats> = {};
  for (const [id, t] of Object.entries(await db.statTotals())) {
    out[id] = {
      scans: t.rated1 + t.rated2 + t.rated3 + t.rated4 + t.rated5,
      copied: t.copied,
      byRating: { 1: t.rated1, 2: t.rated2, 3: t.rated3, 4: t.rated4, 5: t.rated5 },
    };
  }
  return out;
}
