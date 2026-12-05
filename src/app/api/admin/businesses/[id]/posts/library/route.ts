import { adminRoute, BadInput, body } from "@/lib/admin-api";
import { addLibraryPhoto } from "@/lib/reviews/google-posts";
import { getBusiness } from "@/lib/reviews/store";
import { hasReviewReplies } from "@/lib/reviews/types";

/** Add one photo to the client's photo library. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => {
    const business = await getBusiness((await params).id);
    if (!business || !hasReviewReplies(business)) throw new BadInput("Google posts need the client's Google connection (Auto-replies service).");
    return { photo: await addLibraryPhoto(business, await body(req)) };
  });
}
