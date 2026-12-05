import { hasReviewReplies } from "@/lib/reviews/types";
import { ServiceNotTaken } from "../../parts";
import PostsTab from "../../posts-tab";
import { clientFor, type ClientParams } from "../data";

export default async function ClientPostsPage({ params }: ClientParams) {
  const { id } = await params;
  const { b, plan } = await clientFor(id);
  if (!hasReviewReplies(b)) return <ServiceNotTaken id={id} service="Google posts" />;
  return <PostsTab business={b} plan={plan} />;
}
