import { storageLabel } from "@/lib/db";
import { statsByBusiness } from "@/lib/reviews/store";
import { providerNames } from "@/lib/reviews/ai";
import { hasPosts, hasReviewQr, hasReviewReplies, hasSocial } from "@/lib/reviews/types";
import { dueOf, loadBoard, postsState, qrState, socialState } from "../board";
import ClientsView, { type ClientRow } from "./clients-view";
import { NO_STATS } from "./parts";

export const metadata = { title: "Clients" };

export default async function ClientsPage() {
  const [{ businesses, plans, replyStatuses, google, meta, postsBy, socialBy, needs, today }, stats] = await Promise.all([loadBoard(), statsByBusiness()]);
  // One row per client, worked out here so the list gets words and counts, not every post and photo.
  const rows: ClientRow[] = businesses.map((b) => {
    const s = stats[b.id] ?? NO_STATS;
    return {
      b,
      todo: needs[b.id].length,
      qr: hasReviewQr(b) ? { ...qrState(b, today), rated: s.scans, sent: s.copied } : null,
      replies: hasReviewReplies(b) ? replyStatuses[b.id] ?? null : null,
      posts: hasPosts(b) ? postsState(b, google[b.id], postsBy[b.id] ?? [], today) : null,
      social: hasSocial(b) ? socialState(b, meta[b.id], socialBy[b.id] ?? [], today) : null,
      due: dueOf(b, today),
      plan: plans.find((p) => p.id === b.planId)?.name ?? "",
    };
  });
  return <ClientsView rows={rows} plans={plans} aiProviders={providerNames()} storage={storageLabel()} />;
}
