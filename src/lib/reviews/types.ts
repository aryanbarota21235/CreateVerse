export const REVIEW_CATEGORIES = [
  "Restaurant",
  "Café",
  "Sweet Shop",
  "Bakery",
  "Salon",
  "Spa",
  "Clinic",
  "Hospital",
  "Dental Clinic",
  "Gym",
  "Hotel",
  "Resort",
  "Retail Store",
  "Real Estate",
  "Coaching Centre",
  "Immigration Consultancy",
  "Digital Marketing Agency",
  "Car Service Centre",
  "Bike Service Centre",
  "Laptop Repair",
  "Mobile Repair",
  "TV Repair",
  "Other",
] as const;

/** Quick picks in the admin. Any other language can be typed in; the AI writes in whatever is set. */
export const REVIEW_LANGUAGES = [
  "English",
  "Hindi",
  "Hinglish",
  "Punjabi",
  "Haryanvi",
  "Urdu",
  "Marathi",
  "Gujarati",
  "Bengali",
  "Tamil",
  "Telugu",
  "Kannada",
  "Malayalam",
  "Odia",
] as const;

/** The built-in (no-AI) writer only knows these; other languages fall back to English without AI. */
export const TEMPLATE_LANGUAGES = ["English", "Hinglish", "Hindi", "Punjabi"] as const;
export type ReviewLanguage = (typeof TEMPLATE_LANGUAGES)[number];

export const MAX_LANGUAGES = 6;

/** One short name for each mix of services. The website's service switch uses it, and sign-ups and plans save it. */
export const CLIENT_OFFERINGS = ["qr", "replies", "posts", "both", "qr-posts", "replies-posts", "all"] as const;
export type ClientOffering = (typeof CLIENT_OFFERINGS)[number];

/** What a client can take, in any mix. */
export const SERVICES = ["qr", "replies", "posts", "social"] as const;
export type Service = (typeof SERVICES)[number];
export const SERVICE_NAME: Record<Service, string> = { qr: "Review QR", replies: "Auto-replies", posts: "Google posts", social: "Instagram and Facebook" };
/** Sold on the website's sign-up form. Instagram and Facebook is set up from the admin only, for now. */
export const WEBSITE_SERVICES: readonly Service[] = ["qr", "replies", "posts"];
export const SERVICE_BLURB: Record<Service, string> = {
  qr: "Counter QR that gets customers posting Google reviews.",
  replies: "A reply to every new Google review, every day.",
  posts: "Posts on the Google listing, made and scheduled by us.",
  social: "Posts on their Instagram and Facebook Page, made and scheduled by us.",
};
const OFFERING_SERVICES: Record<ClientOffering, Service[]> = {
  qr: ["qr"], replies: ["replies"], posts: ["posts"], both: ["qr", "replies"],
  "qr-posts": ["qr", "posts"], "replies-posts": ["replies", "posts"], all: ["qr", "replies", "posts"],
};
export const servicesOfOffering = (o: ClientOffering | undefined): Service[] => OFFERING_SERVICES[o ?? "qr"] ?? OFFERING_SERVICES.qr;
/** In the fixed order, without repeats or unknown names. */
export const cleanServices = (list: readonly unknown[]): Service[] => SERVICES.filter((s) => list.includes(s));
/** "Review QR + Auto-replies" */
export const serviceNames = (list: readonly Service[]) => cleanServices(list).map((s) => SERVICE_NAME[s]).join(" + ") || "No service";
export const sameServices = (a: readonly Service[], b: readonly Service[]) => cleanServices(a).join() === cleanServices(b).join();
/** The mix name for a set of services. */
export const offeringOf = (services: readonly Service[]): ClientOffering => CLIENT_OFFERINGS.find((o) => sameServices(OFFERING_SERVICES[o], services)) ?? "qr";

export interface ReviewBusiness {
  id: string;
  slug: string;
  name: string;
  category: string;
  city: string;
  /** Comma-separated things customers can mention, e.g. "biryani, rooftop seating, quick service" */
  highlights: string;
  /** What the business wants to be found for on Google, e.g. "sweet shop" or "TV repair shop" */
  keyword: string;
  /** Line under the name on the poster and review page; empty = nothing */
  tagline: string;
  /**
   * Services a customer picks from after rating ("SSD upgrade, Screen replacement"), comma
   * separated; suggestions are then about that service. Empty = the category's list.
   */
  services: string;
  /** The question above those picks on the review page; empty = "What did you get done?" */
  pickQuestion: string;
  /**
   * What reviews from one pick should say, by pick name ({"Property broker": "listed my flats,
   * got genuine buyer calls"}). Overrides `reviewBrief` for customers who choose that pick.
   */
  serviceNotes: Record<string, string>;
  /**
   * The team's own words on what the reviews should say and who writes them ("brokers who listed
   * on the site: genuine leads, sold faster"). Empty = the category's usual topics.
   */
  reviewBrief: string;
  /** Languages customers can pick on the review page; the first is the default. */
  languages: string[];
  /** Google Place ID, used to build the write-review link */
  placeId: string;
  /** Optional override, e.g. a g.page/r/... short link from Google Business Profile */
  reviewUrl: string;
  /**
   * The services this client has. Records saved before Google posts was a service of its own carry
   * `offering` (QR, replies or both) instead; the store turns that into `sold` when it reads them.
   */
  sold: Service[];
  /** Set while the client has a service that uses their Google account (Auto-replies or Google posts). */
  replyEnrollmentId?: string;
  active: boolean;
  // --- client & subscription ---
  contactName: string;
  phone: string;
  email: string;
  planId: string;
  /** Last day the QR works, "YYYY-MM-DD". Empty = not paid yet. */
  paidUntil: string;
  /** The sign-up this client came from, if any */
  signupId: string;
  /** Earlier QR link names: printed QR codes with these still open this client's page */
  oldSlugs?: string[];
  createdAt: string;
}

export type ReviewBusinessInput = Omit<ReviewBusiness, "id" | "createdAt">;

type Sold = Pick<ReviewBusiness, "sold">;
export const hasReviewQr = (b: Sold) => b.sold.includes("qr");
export const hasReviewReplies = (b: Sold) => b.sold.includes("replies");
export const hasPosts = (b: Sold) => b.sold.includes("posts");
/** Posts on the client's Instagram and Facebook Page, through their own Facebook sign-in. */
export const hasSocial = (b: Sold) => b.sold.includes("social");
/** Auto-replies and Google posts both work through the client's own Google account and listing. */
export const usesGoogle = (b: Sold) => hasReviewReplies(b) || hasPosts(b);

export interface ReviewEvent {
  id: string;
  createdAt: string;
  businessId: string;
  type: ReviewEventType;
  rating: number | null;
}

export interface Plan {
  id: string;
  createdAt: string;
  /** The services this plan covers: one, or several sold together at one price. */
  services: Service[];
  /** The mix name for the same services, worked out from them. */
  offering: ClientOffering;
  name: string;
  priceInr: number;
  months: number;
  description: string;
  /** What's included, one line each, shown as a checklist on the pricing card */
  features: string[];
  /** Highlighted as "Most popular" on the pricing page */
  popular: boolean;
  active: boolean;
}

export const SIGNUP_STATUSES = ["New", "Contacted", "Converted", "Rejected"] as const;
export type SignupStatus = (typeof SIGNUP_STATUSES)[number];

export interface Signup {
  id: string;
  createdAt: string;
  businessName: string;
  contactName: string;
  phone: string;
  email: string;
  category: string;
  city: string;
  mapsLink: string;
  /** The mix of services picked on the website. Sign-ups from before services existed are Review QR. */
  offering?: ClientOffering;
  planId: string;
  branches: number;
  message: string;
  status: SignupStatus;
  notes: string;
  businessId: string;
}

export const PAYMENT_METHODS = ["UPI", "Bank transfer", "Cash", "Cheque", "Other"] as const;

export interface Payment {
  id: string;
  createdAt: string;
  businessId: string;
  amountInr: number;
  method: string;
  months: number;
  paidOn: string;
  note: string;
}

export const ENQUIRY_STATUSES = ["New", "Contacted", "Qualified", "Closed Won", "Lost"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export interface Enquiry {
  id: string;
  createdAt: string;
  name: string;
  phone: string;
  email: string;
  company: string;
  service: string;
  budget: string;
  source: string;
  channel: string;
  message: string;
  status: EnquiryStatus;
  notes: string;
}

/** Today in India as "YYYY-MM-DD". */
export const todayIST = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

export type Subscription = "Active" | "Expiring" | "Expired" | "Unpaid" | "Paused";

export function subscriptionOf(b: Pick<ReviewBusiness, "active" | "paidUntil">, today = todayIST()): Subscription {
  if (!b.active) return "Paused";
  if (!b.paidUntil) return "Unpaid";
  if (b.paidUntil < today) return "Expired";
  const days = (Date.parse(b.paidUntil) - Date.parse(today)) / 86_400_000;
  return days <= 7 ? "Expiring" : "Active";
}

/** The customer page works only for active, paid-up businesses. */
export const isLive = (b: Pick<ReviewBusiness, "active" | "paidUntil">) =>
  ["Active", "Expiring"].includes(subscriptionOf(b));

/** Auto-replies and Google posts run only while a payment covers today. "Pause QR" does not stop them. */
export const isPaidUp = (b: Pick<ReviewBusiness, "paidUntil">, today = todayIST()) => Boolean(b.paidUntil) && b.paidUntil >= today;

/** Adds whole months to a "YYYY-MM-DD" date, returning the day before (a 1-month plan from 1 Jan runs to 31 Jan). */
export function addMonths(from: string, months: number): string {
  const d = new Date(`${from}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * The day a payment's months start, and the day they end. A client still paid up on the payment date gets
 * the months added after their paid-until; anyone else starts on the payment date itself (not on today).
 */
export function paidPeriod(paidUntil: string | null | undefined, paidOn: string, months: number) {
  let from = paidOn;
  if (paidUntil && paidUntil >= paidOn) {
    const d = new Date(`${paidUntil}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    from = d.toISOString().slice(0, 10);
  }
  return { from, until: addMonths(from, months), extends: from !== paidOn };
}

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export type ReviewEventType = "rated" | "copied";

export interface ReviewStats {
  scans: number;
  copied: number;
  byRating: Record<1 | 2 | 3 | 4 | 5, number>;
}

/**
 * Google's write-review link, in the exact form Google's own "Ask for reviews" share button
 * produces (the same link RevmeAI uses). Its source/laa parameters mark it as a review request.
 */
export function googleReviewUrl(b: Pick<ReviewBusiness, "placeId" | "reviewUrl">): string {
  if (b.reviewUrl) return b.reviewUrl;
  return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(b.placeId)}&source=g.page.m.ia._&laa=nmx-review-solicitation-ia2`;
}

/** City value for a business that works all over India (online): reviews say "in India". */
export const ALL_INDIA = "India";
export const isAllIndia = (city: string | undefined) => (city ?? "").trim().toLowerCase() === "india";
export const DEFAULT_PICK_QUESTION = "What did you get done?";

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
