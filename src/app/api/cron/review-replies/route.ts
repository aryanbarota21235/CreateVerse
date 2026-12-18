import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { enrolledReplyChecks, runAutoReplies } from "@/lib/reviews/auto-replies";
import { googleOAuthConfigured } from "@/lib/reviews/business-profile";
import { runDuePosts } from "@/lib/reviews/google-posts";
import { listBusinesses } from "@/lib/reviews/store";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!googleOAuthConfigured()) return NextResponse.json({ skipped: "Google connection is missing" });

  const signal = AbortSignal.timeout(43_000);
  const clients = await enrolledReplyChecks(await listBusinesses());
  let checked = 0;
  let posted = 0;
  let failed = 0;
  for (let start = 0; start < clients.length && !signal.aborted; start += 4) {
    const batch = clients.slice(start, start + 4);
    const results = await Promise.allSettled(batch.map((client) => runAutoReplies(client, signal)));
    for (const result of results) {
      if (result.status === "rejected") {
        failed++;
        console.error("[replies] A scheduled check could not finish", result.reason instanceof Error ? result.reason.message : "Unknown failure");
        continue;
      }
      if (!result.value.skipped) checked++;
      if (result.value.error) failed++;
      posted += result.value.posted;
    }
  }
  // ?only=replies is the extra check every 2 hours (GitHub Actions): replies only. Scheduled posts
  // go out once a day, in Vercel's daily run at about 10 a.m.
  if (new URL(request.url).searchParams.get("only") === "replies") {
    return NextResponse.json({ checked, posted, failed, eligible: clients.length });
  }
  // Scheduled photo posts whose date has come go out in the same daily run.
  const posts = await runDuePosts(signal).catch((e: unknown) => {
    console.error("[posts] The scheduled posts could not run", e instanceof Error ? e.message : "Unknown failure");
    return { due: 0, posted: 0, failed: 0 };
  });
  return NextResponse.json({ checked, posted, failed, eligible: clients.length, posts });
}
