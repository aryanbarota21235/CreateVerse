import { adminRoute, BadInput, body } from "@/lib/admin-api";
import { replySettingsFor } from "@/lib/reviews/auto-replies";
import { captionAiConfigured, createPost, listLibrary, listPosts } from "@/lib/reviews/google-posts";
import { getBusiness } from "@/lib/reviews/store";
import { hasReviewReplies, isPaidUp } from "@/lib/reviews/types";

type Context = { params: Promise<{ id: string }> };

async function postClient({ params }: Context) {
  const business = await getBusiness((await params).id);
  if (!business || !hasReviewReplies(business)) throw new BadInput("Google posts need the client's Google connection (Auto-replies service).");
  return business;
}

export async function GET(_req: Request, context: Context) {
  return adminRoute(async () => {
    const business = await postClient(context);
    const [posts, library, settings] = await Promise.all([listPosts(business.id), listLibrary(business.id), replySettingsFor(business)]);
    return { posts, library, ready: Boolean(settings.locationId), aiConfigured: captionAiConfigured(), paidUp: isPaidUp(business) };
  });
}

export async function POST(req: Request, context: Context) {
  return adminRoute(async () => {
    const business = await postClient(context);
    return { post: await createPost(business, await body(req)) };
  });
}
