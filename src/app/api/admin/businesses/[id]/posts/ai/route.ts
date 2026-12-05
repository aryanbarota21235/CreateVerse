import { adminRoute, BadInput, body } from "@/lib/admin-api";
import { createAiPosts } from "@/lib/reviews/google-posts";
import { getBusiness } from "@/lib/reviews/store";
import { hasReviewReplies } from "@/lib/reviews/types";

export const maxDuration = 60;

/** Make N posts with AI from the photo library and put them in the waiting list. Nothing is posted here. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => {
    const business = await getBusiness((await params).id);
    if (!business || !hasReviewReplies(business)) throw new BadInput("Google posts need the client's Google connection (Auto-replies service).");
    return { posts: await createAiPosts(business, await body(req)) };
  });
}
