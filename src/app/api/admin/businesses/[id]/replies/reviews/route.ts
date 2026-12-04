import { adminRoute, BadInput } from "@/lib/admin-api";
import { postedReplies } from "@/lib/reviews/auto-replies";
import { getBusiness } from "@/lib/reviews/store";
import { hasReviewReplies } from "@/lib/reviews/types";

type Context = { params: Promise<{ id: string }> };

/** Replies the auto-replies posted for this client, from our own records (no Google call). */
export async function GET(_req: Request, { params }: Context) {
  return adminRoute(async () => {
    const business = await getBusiness((await params).id);
    if (!business || !hasReviewReplies(business)) throw new BadInput("Only clients with auto-replies have posted replies.");
    return { replies: await postedReplies(business.id) };
  });
}
