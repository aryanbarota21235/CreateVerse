import { NextResponse, type NextRequest } from "next/server";

/*
 * The one gate in front of the admin. A layout cannot do this job: Next still builds the pages inside
 * it and sends their data along with the sign-in form. So a visitor without a valid admin cookie never
 * reaches an admin page at all: every /admin address is answered with the empty sign-in page instead.
 * The address stays the same, so after signing in the page they asked for opens.
 *
 * The check matches isAdmin() in lib/admin-auth.ts (same cookie, same HMAC), written with Web Crypto
 * because this file runs before the Node server code.
 */
const COOKIE = "cv_admin";
const SIGN_IN = "/admin/sign-in";

async function expectedToken(password: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode("createverse-admin-v1"));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function middleware(request: NextRequest) {
  const password = process.env.ADMIN_PASSWORD || process.env.REVIEW_ADMIN_PASSWORD;
  const cookie = request.cookies.get(COOKIE)?.value ?? "";
  if (password && cookie && same(cookie, await expectedToken(password))) return NextResponse.next();
  if (request.nextUrl.pathname === SIGN_IN) return NextResponse.next();
  return NextResponse.rewrite(new URL(SIGN_IN, request.url));
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
