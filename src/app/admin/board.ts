import { listPlans } from "@/lib/admin-data";
import { googleStateByBusiness, replyStatusByBusiness, type GoogleState } from "@/lib/reviews/auto-replies";
import { listAllPosts } from "@/lib/reviews/google-posts";
import { metaStateByBusiness, type MetaState } from "@/lib/reviews/meta";
import { channelOf, type GooglePost } from "@/lib/reviews/posts-types";
import type { ReplyStatus } from "@/lib/reviews/replies-types";
import { listBusinesses } from "@/lib/reviews/store";
import { hasPosts, hasReviewQr, hasReviewReplies, hasSocial, isPaidUp, subscriptionOf, todayIST, usesGoogle, type ReviewBusiness, type Service, type Subscription } from "@/lib/reviews/types";
import { fmtDate, type Tone } from "./kit";
import { REPLY_NEXT, clientPath } from "./clients/parts";

/* What needs the team, worked out in one place: the client's Overview, the Clients list and the Today page all read it from here. */

export type Need = { about: Service | "payment"; text: string; sub: string; action: string; href: string };

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const short = (text: string, max = 70) => (text.length > max ? `${text.slice(0, max).trimEnd()}…` : text);
/** The India date ("YYYY-MM-DD") of a saved moment. */
export const istDay = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3600_000).toISOString().slice(0, 10);

type Google = Pick<GoogleState, "connected" | "locationId">;
type Meta = Pick<MetaState, "connected" | "ready" | "expired">;
export const waitingPosts = (posts: GooglePost[]) =>
  posts.filter((p) => p.status === "scheduled" || p.status === "posting").sort((x, y) => x.date.localeCompare(y.date));

/** Where a client's payment stands. "Pause QR" stops only the QR page, so a paused client who also has replies or posts still counts as paying. */
export const paymentState = (b: ReviewBusiness, today = todayIST()): Subscription => subscriptionOf({ active: b.active || usesGoogle(b) || hasSocial(b), paidUntil: b.paidUntil }, today);

/** The payment word shown beside a client's paid-until date, the same on Today and in the Clients list. */
export function dueOf(b: ReviewBusiness, today = todayIST()): { sub: Subscription; tone: Tone; label: string } {
  const sub = paymentState(b, today);
  if (sub === "Paused") return { sub, tone: "plain", label: "Paused" };
  if (sub === "Unpaid") return { sub, tone: "bad", label: "Not paid" };
  if (sub === "Expired") return { sub, tone: "bad", label: "Expired" };
  const days = Math.round((Date.parse(b.paidUntil) - Date.parse(today)) / 86_400_000);
  return { sub, tone: sub === "Expiring" ? "warn" : "plain", label: days === 0 ? "Today" : `In ${plural(days, "day")}` };
}

/** One word for a client's Review QR page. */
export function qrState(b: ReviewBusiness, today = todayIST()): { label: string; tone: Tone; live: boolean } {
  const sub = subscriptionOf(b, today);
  if (sub === "Paused") return { label: "Paused", tone: "plain", live: false };
  if (sub === "Unpaid") return { label: "Not paid", tone: "bad", live: false };
  if (sub === "Expired") return { label: "Expired", tone: "bad", live: false };
  return { label: "Live", tone: "good", live: true };
}

/** Everything one client needs from the team right now. `posts` are that client's posts. */
export function needsOf(b: ReviewBusiness, ctx: { replyStatus?: ReplyStatus; google?: Google; posts: GooglePost[]; meta?: Meta; socialPosts?: GooglePost[]; today?: string }): Need[] {
  const today = ctx.today ?? todayIST();
  const sub = paymentState(b, today);
  const pay = clientPath(b.id, "payments");
  const needs: Need[] = [];
  if (sub === "Unpaid") needs.push({ about: "payment", text: "No payment recorded", sub: "Nothing runs for this client until a payment is recorded.", action: "Record payment", href: pay });
  if (sub === "Expired")
    needs.push({ about: "payment", text: `The plan ended on ${fmtDate(b.paidUntil)}`, sub: hasReviewQr(b) ? "The QR page shows “not active” and no replies or posts go out." : "No replies or posts go out until a payment is recorded.", action: "Record payment", href: pay });
  if (sub === "Expiring") needs.push({ about: "payment", text: b.paidUntil === today ? "The plan ends today" : `The plan ends on ${fmtDate(b.paidUntil)}`, sub: b.paidUntil === today ? "Renew it today so nothing stops tomorrow." : "Renew it before then so nothing stops.", action: "Record payment", href: pay });
  const { replyStatus, google } = ctx;
  if (replyStatus && ["Connect Google", "Choose location", "Approval needed", "Check failed"].includes(replyStatus))
    needs.push({ about: "replies", text: `Auto-replies: ${replyStatus}`, sub: REPLY_NEXT[replyStatus], ...(["Connect Google", "Choose location"].includes(replyStatus) ? { action: "Open Google connection", href: clientPath(b.id) } : { action: "Open Auto-replies", href: clientPath(b.id, "replies") }) });
  if (hasPosts(b)) {
    const posts = clientPath(b.id, "posts");
    // With Auto-replies too, the missing connection is already said once, above.
    if (!hasReviewReplies(b) && (!google?.connected || !google.locationId))
      needs.push({
        about: "posts", action: "Open Google connection", href: clientPath(b.id),
        text: google?.connected ? "Google posts: choose the listing" : "Google posts: connect Google",
        sub: google?.connected ? "Pick this client’s Google listing so posts can go out." : "Send the client the Google connect link from Overview → Google connection.",
      });
    postNeeds("posts", "Google posts", posts, ctx.posts);
  }
  if (hasSocial(b)) {
    const tab = clientPath(b.id, "social");
    if (!ctx.meta?.ready)
      needs.push({
        about: "social", action: "Open Instagram and Facebook", href: tab,
        text: ctx.meta?.expired ? "Instagram and Facebook: Facebook sign-in expired" : ctx.meta?.connected ? "Instagram and Facebook: choose the Page" : "Instagram and Facebook: connect Facebook",
        sub: ctx.meta?.expired
          ? "Facebook no longer accepts the client's sign-in. Send them a new connect link from the Instagram and Facebook tab."
          : ctx.meta?.connected ? "The client allowed several Pages. Pick the one that gets the posts." : "Send the client the connect link from the Instagram and Facebook tab.",
      });
    postNeeds("social", "Instagram and Facebook", tab, ctx.socialPosts ?? []);
  }
  return needs;

  /** Failed posts, and posts dated after the plan ends: the same two reminders for both kinds of posts. */
  function postNeeds(about: "posts" | "social", name: string, href: string, list: GooglePost[]) {
    const label = about === "social" ? `${name}: ` : "";
    const failed = list.filter((p) => p.status === "failed");
    if (failed.length) needs.push({ about, text: `${label}${plural(failed.length, "post")} did not go out`, sub: short(failed[0].error || `Open ${name} to see why and try again.`), action: `Open ${name}`, href });
    const afterPlan = b.paidUntil ? waitingPosts(list).filter((p) => p.date > b.paidUntil) : [];
    if (afterPlan.length && sub !== "Expired")
      needs.push({ about, text: `${label}${plural(afterPlan.length, "waiting post")} dated after the plan ends`, sub: `The plan ends on ${fmtDate(b.paidUntil)}. Later posts go out only if it is renewed.`, action: "Record payment", href: pay });
  }
}

/** One word for a client's Google posts. `on` means posts can go out: connected, listing chosen and paid. */
export function postsState(b: ReviewBusiness, google: Google | undefined, posts: GooglePost[], today = todayIST()): { label: string; tone: Tone; on: boolean } {
  if (!google?.connected) return { label: "Connect Google", tone: "warn", on: false };
  if (!google.locationId) return { label: "Choose listing", tone: "warn", on: false };
  return sendingState(b, posts, today);
}

/** The same word for a client's Instagram and Facebook posts. `on`: the Page is connected and the client is paid. */
export function socialState(b: ReviewBusiness, meta: Meta | undefined, posts: GooglePost[], today = todayIST()): { label: string; tone: Tone; on: boolean } {
  if (!meta?.connected) return { label: "Connect Facebook", tone: "warn", on: false };
  if (meta.expired) return { label: "Reconnect Facebook", tone: "bad", on: false };
  if (!meta.ready) return { label: "Choose Page", tone: "warn", on: false };
  return sendingState(b, posts, today);
}

function sendingState(b: ReviewBusiness, posts: GooglePost[], today: string): { label: string; tone: Tone; on: boolean } {
  if (!isPaidUp(b, today)) return { label: "Not paid", tone: "bad", on: false };
  const failed = posts.filter((p) => p.status === "failed").length;
  if (failed) return { label: `${plural(failed, "post")} failed`, tone: "bad", on: true };
  const waiting = waitingPosts(posts).length;
  return waiting ? { label: `${waiting} scheduled`, tone: "good", on: true } : { label: "Nothing scheduled", tone: "plain", on: true };
}

/** Every client with what the lists need about them, read once. */
export async function loadBoard() {
  const [businesses, plans, allPosts] = await Promise.all([listBusinesses(), listPlans(), listAllPosts()]);
  const [replyStatuses, google, meta] = await Promise.all([replyStatusByBusiness(businesses), googleStateByBusiness(businesses), metaStateByBusiness()]);
  const today = todayIST();
  // Google posts and Instagram and Facebook posts, each client's own, kept apart.
  const postsBy: Record<string, GooglePost[]> = {};
  const socialBy: Record<string, GooglePost[]> = {};
  for (const post of allPosts) ((channelOf(post) === "social" ? socialBy : postsBy)[post.businessId] ??= []).push(post);
  const needs: Record<string, Need[]> = {};
  for (const b of businesses) {
    needs[b.id] = needsOf(b, {
      replyStatus: replyStatuses[b.id], google: google[b.id], posts: hasPosts(b) ? postsBy[b.id] ?? [] : [],
      meta: meta[b.id], socialPosts: hasSocial(b) ? socialBy[b.id] ?? [] : [], today,
    });
  }
  return { businesses, plans, replyStatuses, google, meta, postsBy, socialBy, needs, today };
}
