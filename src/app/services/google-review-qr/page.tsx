import type { Metadata } from "next";
import { listActivePlans } from "@/lib/admin-data";
import { listCategories } from "@/lib/categories";
import Landing, { type PublicPlan } from "./landing";

// Cached and served instantly; refreshed every minute, and right away when plans or categories
// change in the admin (adminMutation). The "?plans" pop-up is handled in the browser.
export const revalidate = 60;

export const metadata: Metadata = {
  title: "Google Review QR & Auto-Replies — More Reviews, Every One Answered",
  description:
    "Two services for your Google listing: a counter QR that gets customers posting reviews in under a minute, and auto-replies that answer every new Google review for you. See plans and sign up.",
  alternates: { canonical: "https://www.createverse.in/services/google-review-qr" },
};

export default async function GoogleReviewQrPage() {
  const plans: PublicPlan[] = (await listActivePlans().catch(() => [])).map((p) => ({
    id: p.id,
    offering: p.offering,
    name: p.name,
    priceInr: p.priceInr,
    months: p.months,
    description: p.description,
    features: p.features,
    popular: p.popular,
  }));
  const categories = (await listCategories().catch(() => [])).map((c) => c.name);
  return <Landing plans={plans} categories={categories} />;
}
