import { adminRoute, BadInput } from "@/lib/admin-api";
import { performanceReport } from "@/lib/reviews/performance";
import { getBusiness } from "@/lib/reviews/store";

export const maxDuration = 60;

/** The client's Google numbers between two days (?from=YYYY-MM-DD&to=YYYY-MM-DD; last month when left out; &cfrom=…&cto=… to choose the dates to compare with), read live from Google. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => {
    const business = await getBusiness((await params).id);
    if (!business) throw new BadInput("Client not found.");
    const query = new URL(req.url).searchParams;
    return { report: await performanceReport(business, {
      from: query.get("from") ?? "", to: query.get("to") ?? "", compareFrom: query.get("cfrom") ?? "", compareTo: query.get("cto") ?? "",
    }) };
  });
}
