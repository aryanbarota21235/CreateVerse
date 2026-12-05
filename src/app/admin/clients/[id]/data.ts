import { cache } from "react";
import { notFound } from "next/navigation";
import { listPlans } from "@/lib/admin-data";
import { replyStatusByBusiness } from "@/lib/reviews/auto-replies";
import { getBusiness } from "@/lib/reviews/store";

/** The client a page under /admin/clients/[id] is about. Read once per request, shared by the layout and the tab. */
export const clientFor = cache(async (id: string) => {
  const b = await getBusiness(id);
  if (!b) notFound();
  const [plans, statuses] = await Promise.all([listPlans(), replyStatusByBusiness([b])]);
  return { b, plans, plan: plans.find((p) => p.id === b.planId), replyStatus: statuses[b.id] };
});

export type ClientParams = { params: Promise<{ id: string }> };
