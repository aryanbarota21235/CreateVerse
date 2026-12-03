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

export const CLIENT_OFFERINGS = ["qr", "replies", "both"] as const;
export type ClientOffering = (typeof CLIENT_OFFERINGS)[number];
export const CLIENT_OFFERING_LABELS: Record<ClientOffering, string> = {
  qr: "Review QR only",
  replies: "Google replies only",
  both: "Review QR and replies",
};
/** Short names for the service switch on the website and the admin plan groups. */
export const OFFERING_SHORT: Record<ClientOffering, string> = { qr: "Review QR", replies: "Auto-replies", both: "QR + Auto-replies" };
export const OFFERING_BLURB: Record<ClientOffering, string> = {
  qr: "A counter QR: customers scan, pick a review in their language and post it on Google.",
  replies: "Every new Google review gets a polite reply from your business, every day.",
  both: "More reviews from the QR, and every one of them answered.",
};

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
  /** Languages customers can pick on the review page; the first is the default. */
  languages: string[];
  /** Google Place ID, used to build the write-review link */
  placeId: string;
  /** Optional override, e.g. a g.page/r/... short link from Google Business Profile */
  reviewUrl: string;
  /** Older clients were enrolled in the Review QR service. */
  offering?: ClientOffering;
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

export const hasReviewQr = (b: Pick<ReviewBusiness, "offering">) => b.offering !== "replies";
export const hasReviewReplies = (b: Pick<ReviewBusiness, "offering">) => b.offering === "replies" || b.offering === "both";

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
  /** What the client gets on this plan. Plans saved before services existed are Review QR plans. */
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
  /** The service picked on the website. Sign-ups from before services existed are Review QR. */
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

/** Google auto-replies run only while a payment covers today. "Pause QR" does not stop them. */
export const isPaidUp = (b: Pick<ReviewBusiness, "paidUntil">, today = todayIST()) => Boolean(b.paidUntil) && b.paidUntil >= today;

/** Adds whole months to a "YYYY-MM-DD" date, returning the day before (a 1-month plan from 1 Jan runs to 31 Jan). */
export function addMonths(from: string, months: number): string {
  const d = new Date(`${from}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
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

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
