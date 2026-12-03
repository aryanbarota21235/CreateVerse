import type { Metadata } from "next";
import { listActivePlans } from "@/lib/admin-data";
import { listCategories } from "@/lib/categories";
import Landing, { type PublicPlan } from "./landing";

// Cached and served instantly; refreshed every minute, and right away when plans or categories
// change in the admin (adminMutation). The "?plans" pop-up is handled in the browser.
export const revalidate = 60;

export const metadata: Metadata = {
  title: "Google Review QR System — Get More Google Reviews",
  description:
    "A QR code for your counter: customers scan, tap the stars, pick a review in their language, and post it on Google in under a minute. See plans and sign up.",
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
