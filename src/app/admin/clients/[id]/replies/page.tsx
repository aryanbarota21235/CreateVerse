import { postedReplies } from "@/lib/reviews/auto-replies";
import { hasReviewReplies } from "@/lib/reviews/types";
import { ServiceNotTaken } from "../../parts";
import RepliesTab from "../../replies-tab";
import { clientFor, type ClientParams } from "../data";

export default async function ClientRepliesPage({ params }: ClientParams) {
  const { id } = await params;
  const { b, plan, replyStatus } = await clientFor(id);
  if (!hasReviewReplies(b)) return <ServiceNotTaken id={id} service="Auto-replies" />;
  return <RepliesTab b={b} plan={plan} status={replyStatus} posted={(await postedReplies(id)).length} />;
}
