import { BadInput } from "@/lib/admin-api";
import { hasChannel, postService } from "./google-posts";
import type { PostChannel } from "./posts-types";
import { getBusiness } from "./store";
import { SERVICE_NAME } from "./types";

/** `?channel=social` on a posts endpoint means Instagram and Facebook; without it, Google posts. */
export const channelFrom = (req: Request): PostChannel => (new URL(req.url).searchParams.get("channel") === "social" ? "social" : "google");

/** The client a posts endpoint is for, once it is sure they have that kind of posts. */
export async function postClient(req: Request, id: string) {
  const channel = channelFrom(req);
  const business = await getBusiness(id);
  if (!business || !hasChannel(business, channel)) throw new BadInput(`This client does not have ${SERVICE_NAME[postService(channel)]}. Add the service first.`);
  return { business, channel };
}
