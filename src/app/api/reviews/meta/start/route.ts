import { NextResponse } from "next/server";
import { assertMetaInvite, META_CONNECT_COOKIE, META_CONNECT_PATH, META_SESSION_SECONDS, metaAuthorization, metaConfigured, metaInviteBusinessId } from "@/lib/reviews/meta";
import { getBusiness } from "@/lib/reviews/store";

/** The client opens their connect link: check it, then send them to Facebook to sign in and pick their Page. */
export async function GET(request: Request) {
  try {
    if (!metaConfigured()) throw new Error("Meta setup is incomplete.");
    const token = new URL(request.url).searchParams.get("invite") ?? "";
    await assertMetaInvite(await getBusiness(metaInviteBusinessId(token)), token);
    const { url, cookie } = metaAuthorization(token);
    const response = NextResponse.redirect(url, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    response.cookies.set(META_CONNECT_COOKIE, cookie, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: META_CONNECT_PATH, maxAge: META_SESSION_SECONDS,
    });
    return response;
  } catch {
    return new Response("This connect link is unavailable or expired. Ask CreateVerse for a new link.", { status: 400, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  }
}
