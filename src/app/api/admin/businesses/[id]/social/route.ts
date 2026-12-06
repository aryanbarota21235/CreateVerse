import { adminRoute, BadInput, body } from "@/lib/admin-api";
import { chooseMetaPage, createMetaInvite, disconnectMeta } from "@/lib/reviews/meta";
import { getBusiness } from "@/lib/reviews/store";
import { hasSocial } from "@/lib/reviews/types";

type Context = { params: Promise<{ id: string }> };

async function client({ params }: Context) {
  const business = await getBusiness((await params).id);
  if (!business || !hasSocial(business)) throw new BadInput("This client does not have Instagram and Facebook. Add the service first.");
  return business;
}
const said = (e: unknown) => new BadInput(e instanceof Error ? e.message : "That did not work. Try again.");

/** A connect link to send to the client. It works once, for 24 hours. */
export async function POST(_req: Request, context: Context) {
  return adminRoute(async () => ({ url: await createMetaInvite(await client(context)).catch((e) => { throw said(e); }) }));
}

/** Choose which of the Pages the client allowed gets the posts. */
export async function PATCH(req: Request, context: Context) {
  return adminRoute(async () => ({ meta: await chooseMetaPage(await client(context), (await body(req)).pageId).catch((e) => { throw said(e); }) }));
}

/** Forget the client's Facebook access. */
export async function DELETE(_req: Request, context: Context) {
  return adminRoute(async () => {
    await disconnectMeta((await client(context)).id);
    return { ok: true };
  });
}
