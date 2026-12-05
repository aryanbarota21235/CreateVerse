import { BadInput, adminMutation, body, parsePlan } from "@/lib/admin-api";
import { deletePlan, listPlans, updatePlan } from "@/lib/admin-data";
import { listBusinesses } from "@/lib/reviews/store";
import { sameServices } from "@/lib/reviews/types";

type Ctx = { params: Promise<{ id: string }> };

const clientsOn = async (id: string) => (await listBusinesses()).filter((b) => b.planId === id).length;

export async function PATCH(req: Request, { params }: Ctx) {
  return adminMutation(async () => {
    const { id } = await params;
    const patch = parsePlan(await body(req), true);
    const current = (await listPlans()).find((p) => p.id === id);
    if (!current) throw new BadInput("Plan not found.");
    // A client's plan decides their service, so a plan in use keeps its service.
    if (patch.services && !sameServices(patch.services, current.services) && (await clientsOn(id))) {
      throw new BadInput("Clients are on this plan, so its services can't change. Add a new plan instead.");
    }
    return { plan: await updatePlan(id, patch) };
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return adminMutation(async () => {
    const { id } = await params;
    const n = await clientsOn(id);
    if (n) throw new BadInput(`${n} client(s) are on this plan. Hide it instead of deleting.`);
    await deletePlan(id);
  });
}
