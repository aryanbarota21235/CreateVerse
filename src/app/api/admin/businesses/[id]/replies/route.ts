import { adminRoute, BadInput, body } from "@/lib/admin-api";
import { replyProvider } from "@/lib/reviews/ai";
import { configureReplies, countUnreplied, replySettingsFor, runAutoReplies, tryAiReply } from "@/lib/reviews/auto-replies";
import { clientGoogleConfigured, getClientConnection, hasClientGoogleAccess } from "@/lib/reviews/google-connections";
import { getBusiness } from "@/lib/reviews/store";
import { hasReviewReplies, isPaidUp, usesGoogle } from "@/lib/reviews/types";

export const maxDuration = 60;
type Context = { params: Promise<{ id: string }> };

async function replyClient({ params }: Context) {
  const business = await getBusiness((await params).id);
  if (!business || !usesGoogle(business)) throw new BadInput("This client has no service that uses Google.");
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
      hasReplies: hasReviewReplies(business),
    };
  });
}

export async function PATCH(req: Request, context: Context) {
  return adminRoute(async () => {
    const business = await replyClient(context);
    return { settings: await configureReplies(business, (await body(req)) ?? {}) };
  });
}

/** Check for new reviews now; with {"older": "count"} only count reviews with no reply, with {"older": true} reply to a batch of them. */
export async function POST(req: Request, context: Context) {
  return adminRoute(async () => {
    const business = await replyClient(context);
    if (!hasReviewReplies(business)) throw new BadInput("This client does not have Auto-replies.");
    const input = await body(req);
    // A sample reply: shown on the page only, never posted.
    if (typeof input.sample === "string") {
      return { sample: await tryAiReply(business, { review: input.sample.slice(0, 1500), stars: Number(input.stars), tone: typeof input.tone === "string" ? input.tone.slice(0, 300) : "" }) };
    }
    if (!(await replySettingsFor(business)).enabled) throw new BadInput("Turn on auto-replies before running a check.");
    if (!isPaidUp(business)) throw new BadInput("Record a payment first. Auto-replies run only while the client is paid up.");
    const { older } = input;
    if (older === "count") return { count: await countUnreplied(business) };
    const result = older === true ? await runAutoReplies(business, AbortSignal.timeout(50_000), { older: true }) : await runAutoReplies(business);
    return { result, settings: await replySettingsFor(business) };
  });
}
