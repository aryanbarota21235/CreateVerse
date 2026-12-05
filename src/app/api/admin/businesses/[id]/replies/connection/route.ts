import { adminRoute, BadInput } from "@/lib/admin-api";
import { googleAccessToken, listGoogleProfiles } from "@/lib/reviews/business-profile";
import { createGoogleInvite, getClientConnection, refreshTokenFor, saveClientConnection } from "@/lib/reviews/google-connections";
import { getBusiness } from "@/lib/reviews/store";
import { usesGoogle } from "@/lib/reviews/types";

export const maxDuration = 60;
type Context = { params: Promise<{ id: string }> };

async function client(context: Context) {
  const business = await getBusiness((await context.params).id);
  if (!business || !usesGoogle(business)) throw new BadInput("This client has no service that uses Google.");
  return business;
}

export async function GET(_request: Request, context: Context) {
  return adminRoute(async () => {
    const business = await client(context);
    const accessToken = await googleAccessToken(refreshTokenFor(await getClientConnection(business)));
    return { profiles: await listGoogleProfiles(accessToken) };
  });
}

export async function POST(_request: Request, context: Context) {
  return adminRoute(async () => ({ url: await createGoogleInvite(await client(context)) }));
}

export async function DELETE(_request: Request, context: Context) {
  return adminRoute(async () => {
    const business = await client(context);
    const connection = await getClientConnection(business);
    if (connection?.encryptedToken) await saveClientConnection(business, connection.version, null);
    return { ok: true };
  });
}
