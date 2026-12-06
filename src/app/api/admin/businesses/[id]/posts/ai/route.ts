import { adminRoute, body } from "@/lib/admin-api";
import { createAiPosts } from "@/lib/reviews/google-posts";
import { postClient } from "@/lib/reviews/post-client";

export const maxDuration = 60;

/** Make N posts with AI from the photo library and put them in the waiting list. Nothing is posted here. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => {
    const { business, channel } = await postClient(req, (await params).id);
    return { posts: await createAiPosts(business, await body(req), channel) };
  });
}
