import { NextResponse } from "next/server";
import { adminConfigured, checkPassword, clearAdminCookie, setAdminCookie } from "@/lib/admin-auth";
import { clearLimit, clientIp, isOver, overLimit } from "@/lib/rate-limit";

// Against password guessing: a pause on every wrong password, and after 8 wrong passwords in
// 15 minutes the address is turned away (even with the right password) until that window ends.
const TRIES = 8;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(req: Request) {
  if (!adminConfigured()) {
    return NextResponse.json({ error: "ADMIN_PASSWORD is not set on the server." }, { status: 500 });
  }
  const ip = clientIp(req);
  if (isOver("admin-login", ip, TRIES)) {
    return NextResponse.json({ error: "Too many wrong passwords. Try again in 15 minutes." }, { status: 429 });
  }
  const { password } = (await req.json().catch(() => ({}))) as { password?: unknown };
  if (typeof password !== "string" || !checkPassword(password)) {
    overLimit("admin-login", ip, TRIES, WINDOW_MS);
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  }
  clearLimit("admin-login", ip);
  await setAdminCookie();
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  await clearAdminCookie();
  return NextResponse.json({ ok: true });
}
