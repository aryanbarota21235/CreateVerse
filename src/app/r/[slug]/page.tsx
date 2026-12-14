import type { Metadata } from "next";
import Image from "next/image";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin-auth";
import { getBusinessByOldSlug, getBusinessBySlug } from "@/lib/reviews/store";
import type { ReviewBusiness } from "@/lib/reviews/types";
import { googleReviewUrl, hasReviewQr, isAllIndia, isLive } from "@/lib/reviews/types";
import { CARD, ROOT } from "@/lib/reviews/look";
import { savedPools, servicesFor } from "@/lib/reviews/generate";
import ReviewFlow from "./review-flow";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const b = await getBusinessBySlug(slug);
  return {
    title: b ? `Review ${b.name}` : "Review",
    robots: { index: false, follow: false },
  };
}

function NotActive({ name }: { name: string }) {
  return (
    <div className={`${ROOT} flex items-center justify-center px-4`}>
      <div className={`${CARD} w-full max-w-sm p-6 text-center`}>
        <h1 className="text-lg font-semibold text-slate-900">{name}</h1>
        <p className="mt-2 text-sm text-slate-500">This review page isn&apos;t active right now. Thank you for visiting!</p>
        <Image src="/logo.png" alt="CreateVerse" width={96} height={40} className="mx-auto mt-6 h-auto w-24 opacity-80" />
      </div>
    </div>
  );
}

/** The client dropped the Review QR, but codes may still be printed in the shop: send customers to Google's own review form. */
function qrDropped(b: ReviewBusiness) {
  if (b.reviewUrl || b.placeId) redirect(googleReviewUrl(b));
  return <NotActive name={b.name} />;
}

export default async function ReviewPage({ params }: Props) {
  const { slug } = await params;
  const b = await getBusinessBySlug(slug);
  if (!b) {
    // A QR printed before the link name was changed: send it to the current page.
    const moved = await getBusinessByOldSlug(slug);
    if (moved) return hasReviewQr(moved) ? permanentRedirect(`/r/${moved.slug}`) : qrDropped(moved);
    notFound();
  }
  if (!hasReviewQr(b)) return qrDropped(b);

  const live = isLive(b);
  // The CreateVerse team can open any client's page (to test before payment).
  const preview = !live && (await isAdmin());

  if (!live && !preview) return <NotActive name={b.name} />;

  const [pools, services] = await Promise.all([savedPools(b).catch(() => ({})), servicesFor(b).catch(() => [])]);

  return (
    <div
      className={`${ROOT} px-4 pt-6 sm:pt-12`}
      style={{ backgroundImage: "linear-gradient(180deg, #E3F0FA 0%, #F4F7FA 38%, #F4F7FA 100%)" }}
    >
      {preview && (
        <p className="mx-auto mb-3 max-w-[25rem] rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs font-medium text-amber-800">
          Admin preview: customers see “not active” until a payment is recorded and the client is live.
        </p>
      )}
      <ReviewFlow slug={b.slug} name={b.name} category={b.tagline.trim()} googleUrl={googleReviewUrl(b)} languages={b.languages} services={services} question={b.pickQuestion} askPlace={isAllIndia(b.city)} pools={pools} />
    </div>
  );
}
