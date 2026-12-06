import { type NextRequest, NextResponse } from "next/server";
import { assertMetaInvite, completeMetaConnection, META_CONNECT_COOKIE, META_CONNECT_PATH, metaInviteBusinessId, readMetaSession } from "@/lib/reviews/meta";
import { getBusiness } from "@/lib/reviews/store";

function result(connected: boolean) {
  const title = connected ? "Facebook Page connected" : "The connection could not be completed";
  const message = connected
    ? "CreateVerse can now post on your Facebook Page, and on Instagram when an Instagram account is linked to that Page. You can close this tab."
    : "Open your original connect link and try again, and allow at least one Page. Or ask CreateVerse for a new link.";
  const response = new NextResponse(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><main style="max-width:38rem;margin:12vh auto;padding:1.5rem;font:1rem system-ui,sans-serif;line-height:1.5"><h1 style="font-size:1.4rem">${title}</h1><p>${message}</p></main></html>`, {
    status: connected ? 200 : 400,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
  response.cookies.set(META_CONNECT_COOKIE, "", { path: META_CONNECT_PATH, maxAge: 0 });
  return response;
}

/** The client comes back from Facebook. Their Page access is saved only if the return matches the link they opened. */
export async function GET(request: NextRequest) {
  try {
    const session = readMetaSession(request.cookies.get(META_CONNECT_COOKIE)?.value ?? "");
    const code = request.nextUrl.searchParams.get("code");
    if (!code || request.nextUrl.searchParams.get("state") !== session.state) return result(false);
    const business = await assertMetaInvite(await getBusiness(metaInviteBusinessId(session.invite)), session.invite);
    const invite = JSON.parse(Buffer.from(session.invite.split(".")[0], "base64url").toString("utf8")) as { version: string | null };
    return result(await completeMetaConnection(business, invite.version, code));
  } catch {
    // The code, the access keys and the signed link are never logged.
    return result(false);
  }
}
