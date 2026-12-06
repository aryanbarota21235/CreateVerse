import { adminRoute, body, str } from "@/lib/admin-api";
import { makePicture } from "@/lib/reviews/ai-picture";
import { postClient } from "@/lib/reviews/post-client";

export const maxDuration = 60;

/** Makes one picture with AI for a post. Nothing is saved or posted: the admin looks at it first. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => {
    const { business, channel } = await postClient(req, (await params).id);
    return { image: await makePicture(business, str((await body(req)).idea, 300), channel) };
  });
}
