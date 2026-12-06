import { adminRoute, BadInput, body, str } from "@/lib/admin-api";
import { chooseSearchSite, createSearchInvite, removeSearchConnection, searchBreakdown, searchReport } from "@/lib/reviews/search-console";
import { getBusiness } from "@/lib/reviews/store";

export const maxDuration = 60;
type Context = { params: Promise<{ id: string }> };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

async function client(context: Context) {
  const business = await getBusiness((await context.params).id);
  if (!business) throw new BadInput("Client not found.");
  return business;
}

/** The website's Google Search numbers for ?from&to, against ?cfrom&cto when given. */
export async function GET(req: Request, context: Context) {
  return adminRoute(async () => {
    const query = new URL(req.url).searchParams;
    const [from, to, cfrom, cto] = ["from", "to", "cfrom", "cto"].map((name) => query.get(name) ?? "");
    if (!DAY.test(from) || !DAY.test(to) || from > to) throw new BadInput("Pick both dates.");
    // ?query=… gives the pages one search opened; ?page=… the searches that reached one page.
    const [search, page] = [str(query.get("query"), 300), str(query.get("page"), 500)];
    if (search || page) return { rows: await searchBreakdown(await client(context), { from, to }, search ? "query" : "page", search || page) };
    const compared = DAY.test(cfrom) && DAY.test(cto) && cfrom <= cto;
    return { search: await searchReport(await client(context), { from, to, cfrom: compared ? cfrom : "", cto: compared ? cto : "" }) };
  });
}

/** A one-time link that the owner of the website's Search Console opens to give read-only access. */
export async function POST(_req: Request, context: Context) {
  return adminRoute(async () => ({ url: await createSearchInvite(await client(context)) }));
}

/** Choose which of the account's websites is this client's. */
export async function PATCH(req: Request, context: Context) {
  return adminRoute(async () => {
    await chooseSearchSite(await client(context), str((await body(req)).site, 300));
    return { ok: true };
  });
}

export async function DELETE(_req: Request, context: Context) {
  return adminRoute(async () => {
    await removeSearchConnection(await client(context));
    return { ok: true };
  });
}
