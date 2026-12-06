import { NextResponse } from "next/server";
import { assertGoogleInvite, clientGoogleConfigured, GOOGLE_CONNECT_COOKIE, GOOGLE_CONNECT_PATH, googleAuthorization, readGoogleInvite, SESSION_SECONDS } from "@/lib/reviews/google-connections";
import { assertSearchInvite, SEARCH_SCOPE } from "@/lib/reviews/search-console";
import { getBusiness } from "@/lib/reviews/store";

export async function GET(request: Request) {
  try {
    if (!clientGoogleConfigured()) throw new Error("Google connection setup is incomplete.");
    const token = new URL(request.url).searchParams.get("invite") ?? "";
    const invite = readGoogleInvite(token);
    const forSearch = invite.kind === "search";
    if (forSearch) await assertSearchInvite(await getBusiness(invite.businessId), invite);
    else await assertGoogleInvite(await getBusiness(invite.businessId), invite);
    const { url, cookie } = googleAuthorization(token, forSearch ? SEARCH_SCOPE : undefined);
    const response = NextResponse.redirect(url, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    response.cookies.set(GOOGLE_CONNECT_COOKIE, cookie, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: GOOGLE_CONNECT_PATH, maxAge: SESSION_SECONDS,
    });
    return response;
  } catch {
    return new Response("This Google connection link is unavailable or expired. Ask CreateVerse for a new link.", { status: 400, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  }
}
