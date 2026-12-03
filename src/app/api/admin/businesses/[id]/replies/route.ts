import { adminRoute, BadInput, body } from "@/lib/admin-api";
import { replyProvider } from "@/lib/reviews/ai";
import { configureReplies, replySettingsFor, runAutoReplies } from "@/lib/reviews/auto-replies";
import { clientGoogleConfigured, getClientConnection, hasClientGoogleAccess } from "@/lib/reviews/google-connections";
import { getBusiness } from "@/lib/reviews/store";
import { hasReviewReplies } from "@/lib/reviews/types";

export const maxDuration = 60;
type Context = { params: Promise<{ id: string }> };

async function replyClient({ params }: Context) {
  const business = await getBusiness((await params).id);
  if (!business || !hasReviewReplies(business)) throw new BadInput("Google replies are unavailable for this client.");
  return business;
}

export async function GET(_req: Request, context: Context) {
  return adminRoute(async () => {
    const business = await replyClient(context);
    const [settings, connection] = await Promise.all([replySettingsFor(business), getClientConnection(business)]);
    return { settings, googleConfigured: hasClientGoogleAccess(connection), clientConnectConfigured: clientGoogleConfigured(), clientConnected: Boolean(connection?.encryptedToken), aiConfigured: Boolean(replyProvider()) };
  });
}

export async function PATCH(req: Request, context: Context) {
  return adminRoute(async () => {
    const business = await replyClient(context);
    return { settings: await configureReplies(business, (await body(req)) ?? {}) };
  });
}

export async function POST(_req: Request, context: Context) {
  return adminRoute(async () => {
    const business = await replyClient(context);
    if (!(await replySettingsFor(business)).enabled) throw new BadInput("Enable auto-replies before running a check.");
    const result = await runAutoReplies(business);
    return { result, settings: await replySettingsFor(business) };
  });
}
