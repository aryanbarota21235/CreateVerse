import { adminRoute, body } from "@/lib/admin-api";
import { addLibraryPhoto } from "@/lib/reviews/google-posts";
import { postClient } from "@/lib/reviews/post-client";

/** Add one photo to the client's photo library. Google posts and Instagram and Facebook posts share it. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => {
    const { business } = await postClient(req, (await params).id);
    return { photo: await addLibraryPhoto(business, await body(req)) };
  });
}
