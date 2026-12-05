import { adminRoute, BadInput, body } from "@/lib/admin-api";
import { addLibraryPhoto } from "@/lib/reviews/google-posts";
import { getBusiness } from "@/lib/reviews/store";
import { hasPosts } from "@/lib/reviews/types";

/** Add one photo to the client's photo library. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => {
    const business = await getBusiness((await params).id);
    if (!business || !hasPosts(business)) throw new BadInput("This client does not have Google posts. Add the service first.");
    return { photo: await addLibraryPhoto(business, await body(req)) };
  });
}
