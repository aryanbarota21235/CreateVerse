export type ReplyMode = "template" | "ai";

export const REPLY_RATINGS = [1, 2, 3, 4, 5] as const;
export type ReplyRating = (typeof REPLY_RATINGS)[number];
export type ReplyTemplates = Record<ReplyRating, string>;
export const DEFAULT_REPLY_TEMPLATES: ReplyTemplates = {
  1: "Thank you for sharing your feedback. We’re sorry your experience fell short. Please contact us directly so we can look into it.",
  2: "We’re sorry your experience fell short. Thank you for taking the time to let us know. We’d welcome a chance to hear more.",
  3: "Thank you for sharing your feedback. We appreciate hearing about your experience and will use it to improve.",
  4: "Thank you for your review! We appreciate your feedback and hope to see you again.",
  5: "Thank you for the 5-star rating! We appreciate your support.",
};
export const REPLY_TEMPLATE_LENGTH = 500;
export const SIGN_OFF_LENGTH = 80;

export const defaultSignOff = (businessName: string) => `Team ${businessName}`;

/** The reviewer's first name for "Hi …", or "" when Google hides it or it isn't a usable name. */
export function firstName(reviewer?: { displayName?: string; isAnonymous?: boolean }) {
  if (!reviewer?.displayName || reviewer.isAnonymous) return "";
  const first = reviewer.displayName.trim().split(/\s+/)[0] ?? "";
  if (!/^\p{L}[\p{L}'.-]{0,29}$/u.test(first) || /^a$/i.test(first)) return "";
  return first.charAt(0).toUpperCase() + first.slice(1);
}

/** Every posted reply: "Hi <name>," on top, the reply, then "Best regards," and the sign-off. */
export function formatReply(body: string, name: string, signOff: string) {
  const text = body
    .trim()
    .replace(/^(hi|hello|hey|dear)\b[^\n]*\n+/i, "")
    .replace(/\n+(best regards|regards|warm regards|thanks|thank you|sincerely)[,!.]?\s*\n[\s\S]*$/i, "")
    .trim();
  return `Hi ${name || "there"},\n\n${text}\n\nBest regards,\n${signOff.trim()}`;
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
  /** The line under "Best regards," e.g. "Team Sharma Sweets" */
  signOff: string;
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
