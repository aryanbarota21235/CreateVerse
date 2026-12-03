import { adminRoute, BadInput, body } from "@/lib/admin-api";
import { replyProvider } from "@/lib/reviews/ai";
import { configureReplies, replySettingsFor, runAutoReplies } from "@/lib/reviews/auto-replies";
import { clientGoogleConfigured, getClientConnection, hasClientGoogleAccess } from "@/lib/reviews/google-connections";
import { getBusiness } from "@/lib/reviews/store";
import { hasReviewReplies, isPaidUp } from "@/lib/reviews/types";

export const maxDuration = 60;
type Context = { params: Promise<{ id: string }> };

async function replyClient({ params }: Context) {
  const business = await getBusiness((await params).id);
  if (!business || !hasReviewReplies(business)) throw new BadInput("Google replies are unavailable for this client.");
  return business;
}

/** Names (never values) of the server settings this feature still needs, so the admin screen can say what to add in Vercel. */
function missingServerSettings() {
  const missing: string[] = [];
  if (!process.env.GBP_CLIENT_ID) missing.push("GBP_CLIENT_ID");
  if (!process.env.GBP_CLIENT_SECRET) missing.push("GBP_CLIENT_SECRET");
  if ((process.env.GBP_CONNECTION_SECRET?.length ?? 0) < 32) missing.push("GBP_CONNECTION_SECRET");
  if (!process.env.CRON_SECRET) missing.push("CRON_SECRET");
  return missing;
}

export async function GET(_req: Request, context: Context) {
  return adminRoute(async () => {
    const business = await replyClient(context);
    const [settings, connection] = await Promise.all([replySettingsFor(business), getClientConnection(business)]);
    return {
      settings,
      googleConfigured: hasClientGoogleAccess(connection),
      clientConnectConfigured: clientGoogleConfigured(),
      clientConnected: Boolean(connection?.encryptedToken),
      aiConfigured: Boolean(replyProvider()),
      missingServerSettings: missingServerSettings(),
      paidUp: isPaidUp(business),
    };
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
    if (!(await replySettingsFor(business)).enabled) throw new BadInput("Turn on auto-replies before running a check.");
    if (!isPaidUp(business)) throw new BadInput("Record a payment first. Auto-replies run only while the client is paid up.");
    const result = await runAutoReplies(business);
    return { result, settings: await replySettingsFor(business) };
  });
}
