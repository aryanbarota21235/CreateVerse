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
