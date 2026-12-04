import { adminRoute, BadInput } from "@/lib/admin-api";
import { recentGoogleReviews } from "@/lib/reviews/auto-replies";
import { getBusiness } from "@/lib/reviews/store";
import { hasReviewReplies } from "@/lib/reviews/types";

type Context = { params: Promise<{ id: string }> };

/** Read-only: the client's newest Google reviews and their replies. */
export async function GET(_req: Request, { params }: Context) {
  return adminRoute(async () => {
    const business = await getBusiness((await params).id);
    if (!business || !hasReviewReplies(business)) throw new BadInput("Google reviews can be read only for clients with auto-replies.");
    return await recentGoogleReviews(business);
  });
}
