import { type NextRequest, NextResponse } from "next/server";
import { remove } from "@/lib/db";
import { exchangeGoogleCode } from "@/lib/reviews/business-profile";
import { assertGoogleInvite, GOOGLE_CONNECT_COOKIE, GOOGLE_CONNECT_PATH, googleRedirectUri, GOOGLE_SCOPE, getClientConnection, readGoogleInvite, readGoogleSession, saveClientConnection } from "@/lib/reviews/google-connections";
import { assertSearchInvite, saveSearchConnection, saveSearchFromListing, SEARCH_SCOPE } from "@/lib/reviews/search-console";
import { getBusiness } from "@/lib/reviews/store";

function result(connected: boolean, forSearch = false, withSearch = false) {
  const title = connected ? "Google account connected" : "Google connection could not be completed";
  const message = connected
    ? forSearch ? "CreateVerse can now read your website's Google Search numbers. It cannot change anything. You can close this tab."
      : `CreateVerse can now select your Business Profile${withSearch ? " and read your website's Google Search numbers" : ""}. Auto-replies require your separate approval. You can close this tab.`
    : "Open your original connection link and try again, or ask CreateVerse for a new link.";
  const response = new NextResponse(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><main style="max-width:38rem;margin:12vh auto;padding:1.5rem;font:1rem system-ui,sans-serif"><h1>${title}</h1><p>${message}</p></main></html>`, {
    status: connected ? 200 : 400,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
  response.cookies.set(GOOGLE_CONNECT_COOKIE, "", { path: GOOGLE_CONNECT_PATH, maxAge: 0 });
  return response;
}

export async function GET(request: NextRequest) {
  try {
    const session = readGoogleSession(request.cookies.get(GOOGLE_CONNECT_COOKIE)?.value ?? "");
    const code = request.nextUrl.searchParams.get("code");
    if (!code || request.nextUrl.searchParams.get("state") !== session.state) return result(false);
    const invite = readGoogleInvite(session.invite);
    if (invite.kind === "search") {
      // Search Console has its own connection, so the Business Profile one (and the listing chosen on it) is never touched.
      await assertSearchInvite(await getBusiness(invite.businessId), invite);
      const token = await exchangeGoogleCode(code, session.verifier, googleRedirectUri());
      if (!token.refresh_token || !token.scope?.split(/\s+/).includes(SEARCH_SCOPE)) return result(false);
      await saveSearchConnection(await assertSearchInvite(await getBusiness(invite.businessId), invite), invite.version, token.refresh_token);
      return result(true, true);
    }
    await assertGoogleInvite(await getBusiness(invite.businessId), invite);
    const token = await exchangeGoogleCode(code, session.verifier, googleRedirectUri());
    if (!token.refresh_token || !token.scope?.split(/\s+/).includes(GOOGLE_SCOPE)) return result(false);
    const business = await assertGoogleInvite(await getBusiness(invite.businessId), invite);
    await saveClientConnection(business, invite.version, token.refresh_token);

    const latest = await getBusiness(business.id);
    if (latest?.replyEnrollmentId !== invite.enrollmentId) {
      const connected = await getClientConnection(business);
      if (connected) await remove("google-reply-connections", business.id, { field: "version", value: connected.version });
      return result(false);
    }
    // Search Console rides on the same Allow when the client left it ticked; the listing works either way.
    let withSearch = false;
    if (token.scope.split(/\s+/).includes(SEARCH_SCOPE)) {
      withSearch = await saveSearchFromListing(business, token.refresh_token).then(() => true, () => false);
    }
    return result(true, false, withSearch);
  } catch {
    // The OAuth code, tokens and signed invitation are never logged.
    return result(false);
  }
}
