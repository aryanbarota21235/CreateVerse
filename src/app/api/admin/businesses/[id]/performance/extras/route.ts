import { adminRoute, BadInput } from "@/lib/admin-api";
import { performanceExtras } from "@/lib/reviews/performance-extras";
import { getBusiness } from "@/lib/reviews/store";

export const maxDuration = 60;

/** The slower parts of the Performance page (months, reviews, the listing, words that moved) for ?from=YYYY-MM-DD&to=YYYY-MM-DD. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => {
    const business = await getBusiness((await params).id);
    if (!business) throw new BadInput("Client not found.");
    const query = new URL(req.url).searchParams;
    const [from, to] = [query.get("from") ?? "", query.get("to") ?? ""];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) throw new BadInput("Pick both dates.");
    return { extras: await performanceExtras(business, { from, to }) };
  });
}
