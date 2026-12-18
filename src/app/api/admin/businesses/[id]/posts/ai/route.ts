import { adminRoute, body } from "@/lib/admin-api";
import { createAiPosts, draftAiPosts } from "@/lib/reviews/google-posts";
import { postClient } from "@/lib/reviews/post-client";

export const maxDuration = 60;

/**
 * With draftOnly: AI writes a text for each date of the planner and nothing is saved.
 * Otherwise: make N posts with AI and put them in the waiting list. Nothing is posted here.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => {
    const { business, channel } = await postClient(req, (await params).id);
    const input = await body(req);
    if (input.draftOnly === true) return { texts: await draftAiPosts(business, input, channel) };
    return { posts: await createAiPosts(business, input, channel) };
  });
}
