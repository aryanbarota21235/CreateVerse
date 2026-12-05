import { CLIENT_OFFERINGS, servicesOfOffering, type ClientOffering } from "@/lib/reviews/types";

/* What this page sells: Review QR, Auto-replies and Google posts, alone or together. A "service" here is one such mix, and each plan is for one of them. */
export type Service = ClientOffering;

export type PublicPlan = {
  id: string;
  offering: Service;
  name: string;
  priceInr: number;
  months: number;
  description: string;
  features: string[];
  popular: boolean;
};

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const period = (m: number) => (m === 12 ? "year" : m === 1 ? "month" : `${m} months`);

const withPosts = (s: Service) => servicesOfOffering(s).includes("posts");
/** Google posts show on this page only once a plan that includes them is on sale. Until then the page sells the QR and auto-replies, as before. */
export const sellsPosts = (plans: PublicPlan[]) => plans.some((p) => withPosts(p.offering));

const LABEL: Record<Service, string> = {
  qr: "QR code", replies: "Auto-replies", posts: "Google posts", both: "Both",
  "qr-posts": "QR + Posts", "replies-posts": "Replies + Posts", all: "All three",
};
/** The name on the switch. "Both" is only clear while there are two services to choose from. */
export const serviceLabel = (s: Service, offered: Service[]) => (s === "both" && offered.some(withPosts) ? "QR + Replies" : LABEL[s]);

export const SERVICE_LINE: Record<Service, string> = {
  qr: "A QR for your counter. Customers scan, pick a review in their language and post it on Google.",
  replies: "Every new Google review gets a polite reply from your business, posted for you every day.",
  posts: "Photos, offers and news on your Google listing, planned with you and posted for you on the day.",
  both: "More reviews from the QR, and every one of them answered. The complete package.",
  "qr-posts": "More reviews from the QR, and a Google listing that always has something new on it.",
  "replies-posts": "Every review answered, and fresh posts on your Google listing.",
  all: "More reviews, every one of them answered, and fresh posts on your Google listing. Everything together.",
};
export const SERVICE_FORM: Record<Service, { title: string; after: string; signedUpFor: string }> = {
  qr: { title: "Get your QR code", after: "your QR code and poster arrive on WhatsApp", signedUpFor: "the Google Review QR" },
  replies: { title: "Get auto-replies", after: "we help you connect Google and replies start", signedUpFor: "Google review auto-replies" },
  posts: { title: "Get Google posts", after: "we help you connect Google and plan your first posts", signedUpFor: "Google posts" },
  both: { title: "Get QR and auto-replies", after: "your QR arrives on WhatsApp, and we help you connect Google for replies", signedUpFor: "the Google Review QR and auto-replies" },
  "qr-posts": { title: "Get QR and Google posts", after: "your QR arrives on WhatsApp, and we help you connect Google for posts", signedUpFor: "the Google Review QR and Google posts" },
  "replies-posts": { title: "Get auto-replies and Google posts", after: "we help you connect Google, and replies and posts start", signedUpFor: "auto-replies and Google posts" },
  all: { title: "Get all three", after: "your QR arrives on WhatsApp, and we help you connect Google for replies and posts", signedUpFor: "the Google Review QR, auto-replies and Google posts" },
};
/** How a mix reads in "Ask about …". */
export const ASK_NAME: Record<Service, string> = {
  qr: "the QR code", replies: "auto-replies", posts: "Google posts", both: "QR and auto-replies together",
  "qr-posts": "QR and Google posts", "replies-posts": "auto-replies and Google posts", all: "all three together",
};

/** Mixes that have plans on sale, in switch order. */
export const servicesOf = (plans: PublicPlan[]) => CLIENT_OFFERINGS.filter((s) => plans.some((p) => p.offering === s));
/**
 * Everything a visitor can ask for: the QR, auto-replies and both always; Google posts once they are on sale,
 * with the bundles that have a plan. A choice without a plan is priced on the call.
 */
export const offeredServices = (plans: PublicPlan[]): Service[] => {
  const onSale = servicesOf(plans);
  const posts = sellsPosts(plans);
  return CLIENT_OFFERINGS.filter((s) => (withPosts(s) ? posts && (s === "posts" || onSale.includes(s)) : true));
};
/** The biggest bundle on sale carries the "Best value" tag and is shown first. */
export const bestValue = (offered: Service[]): Service | undefined => (["all", "both"] as const).find((s) => offered.includes(s));
export const defaultService = (plans: PublicPlan[]): Service => {
  const list = servicesOf(plans);
  return bestValue(list) ?? list[0] ?? "both";
};
/** The plan to pre-pick for a service: its "most popular" one, or the only one. */
export const startPlan = (plans: PublicPlan[], s: Service) => {
  const list = plans.filter((p) => p.offering === s);
  return (list.find((p) => p.popular) ?? (list.length === 1 ? list[0] : undefined))?.id ?? "";
};
