import { hasSocial } from "@/lib/reviews/types";
import { ServiceNotTaken } from "../../parts";
import PostsTab from "../../posts-tab";
import { clientFor, type ClientParams } from "../data";

export default async function ClientSocialPage({ params }: ClientParams) {
  const { id } = await params;
  const { b, plan } = await clientFor(id);
  if (!hasSocial(b)) return <ServiceNotTaken id={id} service="Instagram and Facebook" />;
  return <PostsTab business={b} plan={plan} channel="social" />;
}
