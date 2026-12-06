import { adminRoute, BadInput } from "@/lib/admin-api";
import { performanceReport } from "@/lib/reviews/performance";
import { getBusiness } from "@/lib/reviews/store";

export const maxDuration = 60;

/** The client's Google numbers for the last six months, read live from Google. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => {
    const business = await getBusiness((await params).id);
    if (!business) throw new BadInput("Client not found.");
    return { report: await performanceReport(business) };
  });
}
