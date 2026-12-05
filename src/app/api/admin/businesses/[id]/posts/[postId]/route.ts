import { adminRoute, BadInput } from "@/lib/admin-api";
import { deletePost, publishPost } from "@/lib/reviews/google-posts";
import { getBusiness } from "@/lib/reviews/store";

export const maxDuration = 60;
type Context = { params: Promise<{ id: string; postId: string }> };

async function client(context: Context) {
  const { id, postId } = await context.params;
  const business = await getBusiness(id);
  if (!business) throw new BadInput("This client no longer exists.");
  return { business, postId };
}

/** Post now: publishes this post to Google straight away. */
export async function POST(_req: Request, context: Context) {
  return adminRoute(async () => {
    const { business, postId } = await client(context);
    return { post: await publishPost(business, postId) };
  });
}

export async function DELETE(_req: Request, context: Context) {
  return adminRoute(async () => {
    const { business, postId } = await client(context);
    await deletePost(business, postId);
  });
}
