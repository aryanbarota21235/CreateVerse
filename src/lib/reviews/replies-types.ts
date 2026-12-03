export type ReplyMode = "template" | "ai";

export const REPLY_RATINGS = [1, 2, 3, 4, 5] as const;
export type ReplyRating = (typeof REPLY_RATINGS)[number];
export type ReplyTemplates = Record<ReplyRating, string>;
/** The middle of each default reply; the full template adds "Hi {name}," and the sign-off. */
const DEFAULT_REPLY_BODIES: ReplyTemplates = {
  1: "Thank you for sharing your feedback. We’re sorry your experience fell short. Please contact us directly so we can look into it.",
  2: "We’re sorry your experience fell short. Thank you for taking the time to let us know. We’d welcome a chance to hear more.",
  3: "Thank you for sharing your feedback. We appreciate hearing about your experience and will use it to improve.",
  4: "Thank you for your review! We appreciate your feedback and hope to see you again.",
  5: "Thank you for the 5-star rating! We really appreciate your support.",
};
export const REPLY_TEMPLATE_LENGTH = 800;

/** Written in a template where the reviewer's first name goes. */
export const NAME_TAG = "{name}";

const wrap = (body: string, signOff: string) => `Hi ${NAME_TAG},\n\n${body}\n\nBest regards,\n${signOff}`;

/** A new client's replies, already with "Hi {name}," on top and "Best regards, Team <business>" at the end. */
export const defaultTemplates = (businessName: string): ReplyTemplates =>
  Object.fromEntries(Object.entries(DEFAULT_REPLY_BODIES).map(([rating, body]) => [rating, wrap(body, `Team ${businessName}`)])) as ReplyTemplates;

const GREETING = /^(hi|hello|hey|dear)\b[^\n]*(\n+|$)/i;
const CLOSING = /\n+(best regards|kind regards|warm regards|regards|thanks|sincerely)[,!.]?[ \t]*(\n[\s\S]*)?$/i;

/** Templates saved before greetings lived in them were only the middle; show them with the greeting and sign-off they were posted with. */
export function fullTemplate(template: string, signOff: string) {
  const t = template.trim();
  return t.includes(NAME_TAG) || GREETING.test(t) || CLOSING.test(t) ? t : wrap(t, signOff);
}

/** The reviewer's first name for "Hi …", or "" when Google hides it or it isn't a usable name. */
export function firstName(reviewer?: { displayName?: string; isAnonymous?: boolean }) {
  if (!reviewer?.displayName || reviewer.isAnonymous) return "";
  const first = reviewer.displayName.trim().split(/\s+/)[0] ?? "";
  if (!/^\p{L}[\p{L}'.-]{0,29}$/u.test(first) || /^a$/i.test(first)) return "";
  return first.charAt(0).toUpperCase() + first.slice(1);
}

/** The reply as posted: {name} becomes the reviewer's first name, or "there" when Google shows none. */
export const fillName = (text: string, name: string) => text.split(NAME_TAG).join(name || "there");

/** An AI reply keeps the rating's template greeting and sign-off; the AI writes only the middle. */
export function aiReplyInTemplate(template: string, aiText: string) {
  const t = template.trim();
  const head = t.match(GREETING)?.[0].trim() ?? "";
  const tail = t.match(CLOSING)?.[0].trim() ?? "";
  const middle = aiText.trim().replace(GREETING, "").replace(CLOSING, "").trim();
  return [head, middle, tail].filter(Boolean).join("\n\n");
}

export interface GoogleProfile {
  accountId: string;
  locationId: string;
  title: string;
  address: string;
}

export interface ReplySettingsView {
  accountId: string;
  locationId: string;
  mode: ReplyMode;
  templates: ReplyTemplates;
  tone: string;
  enabled: boolean;
  needsRatingApproval: boolean;
  approvalAt: string | null;
  lastCheckAt: string | null;
  lastPosted: number;
  lastError: string | null;
}

export type ReplyStatus = "Connect Google" | "Choose location" | "Approval needed" | "Off" | "Not paid" | "Check failed" | "On";

/** One status word per client, the same in the client list, the client panel and the overview. */
export function replyStatus(s: { connected: boolean; locationId: string; enabled: boolean; lastError: string | null; needsRatingApproval: boolean; paid: boolean }): ReplyStatus {
  if (!s.connected) return "Connect Google";
  if (!s.locationId) return "Choose location";
  if (s.needsRatingApproval) return "Approval needed";
  if (!s.enabled) return "Off";
  if (!s.paid) return "Not paid";
  return s.lastError ? "Check failed" : "On";
}

export const REPLY_STATUS_TONE: Record<ReplyStatus, "plain" | "good" | "warn" | "bad"> = {
  "Connect Google": "warn", "Choose location": "warn", "Approval needed": "warn", Off: "plain", "Not paid": "bad", "Check failed": "bad", On: "good",
};
