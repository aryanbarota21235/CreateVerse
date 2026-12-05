import { after } from "next/server";
import { warmPools } from "@/lib/reviews/generate";
import { adminRoute, assertPlanFits, body, parseBusiness } from "@/lib/admin-api";
import { deleteBusiness, getBusiness, updateBusiness } from "@/lib/reviews/store";
import { sameServices } from "@/lib/reviews/types";

export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  return adminRoute(async () => {
    const { id } = await params;
    const patch = parseBusiness(await body(req), true);
    const current = await getBusiness(id);
    if (!current) throw new Error("Client not found.");
    const sold = patch.sold ?? current.sold;
    const planId = patch.planId ?? current.planId;
    // Checked only when the services or plan change, so older clients can still edit other details.
    if (!sameServices(sold, current.sold) || planId !== current.planId) await assertPlanFits(sold, planId);
    const business = await updateBusiness(id, patch);
    if (!business) throw new Error("Client not found.");
    after(() => warmPools(business));
    return { business };
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return adminRoute(async () => {
    const { id } = await params;
    await deleteBusiness(id);
  });
}
