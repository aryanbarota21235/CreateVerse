export type PublicPlan = {
  id: string;
  offering: "qr" | "replies" | "both";
  name: string;
  priceInr: number;
  months: number;
  description: string;
  features: string[];
  popular: boolean;
};

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const period = (m: number) => (m === 12 ? "year" : m === 1 ? "month" : `${m} months`);

/* The three services sold on this page. Each plan is for one of them. */
export type Service = PublicPlan["offering"];
export const SERVICES: Service[] = ["qr", "replies", "both"];
export const SERVICE_LABEL: Record<Service, string> = { qr: "QR code", replies: "Auto-replies", both: "Both" };
export const SERVICE_LINE: Record<Service, string> = {
  qr: "A QR for your counter. Customers scan, pick a review in their language and post it on Google.",
  replies: "Every new Google review gets a polite reply from your business, posted for you every day.",
  both: "More reviews from the QR, and every one of them answered. The complete package.",
};
export const SERVICE_FORM: Record<Service, { title: string; after: string }> = {
  qr: { title: "Get your QR code", after: "your QR code and poster arrive on WhatsApp" },
  replies: { title: "Get auto-replies", after: "we help you connect Google and replies start" },
  both: { title: "Get QR and auto-replies", after: "your QR arrives on WhatsApp, and we help you connect Google for replies" },
};

/** Services that have plans on sale, in switch order. */
export const servicesOf = (plans: PublicPlan[]) => SERVICES.filter((s) => plans.some((p) => p.offering === s));
/** "Both" is shown first when it has plans. */
export const defaultService = (plans: PublicPlan[]): Service => {
  const list = servicesOf(plans);
  return list.includes("both") || !list.length ? "both" : list[0];
};
/** The plan to pre-pick for a service: its "most popular" one, or the only one. */
export const startPlan = (plans: PublicPlan[], s: Service) => {
  const list = plans.filter((p) => p.offering === s);
  return (list.find((p) => p.popular) ?? (list.length === 1 ? list[0] : undefined))?.id ?? "";
};
