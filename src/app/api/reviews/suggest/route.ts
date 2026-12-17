import { NextResponse } from "next/server";
import { getBusinessBySlug, logEvent } from "@/lib/reviews/store";
import { cleanPlace, suggestReviews } from "@/lib/reviews/generate";
import { hasReviewQr, isLive } from "@/lib/reviews/types";
import { isAdmin } from "@/lib/admin-auth";
import { clientIp, overLimit } from "@/lib/rate-limit";

// A first scan may wait for the AI to write the drafts (capped at about 20 seconds in
// generate.ts); this leaves room for that and the backup reviews.
export const maxDuration = 60;


export async function POST(req: Request) {
  // Basic per-IP limit so a public QR page can't be used to burn AI credits.
  if (overLimit("suggest", clientIp(req), 20, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many requests. Please try again in a few minutes." }, { status: 429 });
  }

  let body: { slug?: unknown; rating?: unknown; first?: unknown; language?: unknown; service?: unknown; place?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const slug = typeof body.slug === "string" ? body.slug : "";
  const rating = Number(body.rating);
  if (!slug || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const business = await getBusinessBySlug(slug);
  if (!business || !hasReviewQr(business) || (!isLive(business) && !(await isAdmin()))) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  if (body.first === true) await logEvent(business.id, "rated", rating);
  const suggestions = await suggestReviews(
    business,
    rating,
    typeof body.language === "string" ? body.language : undefined,
    typeof body.service === "string" ? body.service.slice(0, 80) : "",
    cleanPlace(body.place),
  );
  return NextResponse.json({ suggestions });
}
