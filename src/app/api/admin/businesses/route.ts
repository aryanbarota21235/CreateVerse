import { after } from "next/server";
import { warmPools } from "@/lib/reviews/generate";
import { adminRoute, assertPlanFits, body, parseBusiness } from "@/lib/admin-api";
import { createBusiness } from "@/lib/reviews/store";
import type { ReviewBusinessInput } from "@/lib/reviews/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  return adminRoute(async () => {
    const v = parseBusiness(await body(req)) as ReviewBusinessInput;
    await assertPlanFits(v.offering ?? "qr", v.planId);
    const business = await createBusiness(v);
    after(() => warmPools(business));
    return { business };
  });
}
