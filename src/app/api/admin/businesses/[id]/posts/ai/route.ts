import { adminRoute, BadInput, body } from "@/lib/admin-api";
import { createAiPosts } from "@/lib/reviews/google-posts";
import { getBusiness } from "@/lib/reviews/store";
import { hasPosts } from "@/lib/reviews/types";

export const maxDuration = 60;

/** Make N posts with AI from the photo library and put them in the waiting list. Nothing is posted here. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => {
    const business = await getBusiness((await params).id);
    if (!business || !hasPosts(business)) throw new BadInput("This client does not have Google posts. Add the service first.");
    return { posts: await createAiPosts(business, await body(req)) };
  });
}
