import { adminRoute, body, str } from "@/lib/admin-api";
import { writeCaption } from "@/lib/reviews/google-posts";
import { postClient } from "@/lib/reviews/post-client";

export const maxDuration = 60;

/** Drafts the post text with AI. Nothing is saved or posted. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => {
    const { business, channel } = await postClient(req, (await params).id);
    return { text: await writeCaption(business, str((await body(req)).note, 300), channel) };
  });
}
