import { adminRoute, body } from "@/lib/admin-api";
import { pictureAiConfigured } from "@/lib/reviews/ai-picture";
import { replySettingsFor } from "@/lib/reviews/auto-replies";
import { captionAiConfigured, createPost, listLibrary, listPosts } from "@/lib/reviews/google-posts";
import { metaStateFor } from "@/lib/reviews/meta";
import { postClient } from "@/lib/reviews/post-client";
import { isPaidUp } from "@/lib/reviews/types";

type Context = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Context) {
  return adminRoute(async () => {
    const { business, channel } = await postClient(req, (await params).id);
    const [posts, library] = await Promise.all([listPosts(business.id, channel), listLibrary(business.id)]);
    // "ready" = posts can go out: the Google listing is chosen, or the Facebook Page is connected.
    const meta = channel === "social" ? await metaStateFor(business) : null;
    const ready = meta ? meta.ready : Boolean((await replySettingsFor(business)).locationId);
    return { posts, library, ready, meta, aiConfigured: captionAiConfigured(), pictureAi: pictureAiConfigured(), paidUp: isPaidUp(business) };
  });
}

export async function POST(req: Request, { params }: Context) {
  return adminRoute(async () => {
    const { business, channel } = await postClient(req, (await params).id);
    return { post: await createPost(business, await body(req), channel) };
  });
}
