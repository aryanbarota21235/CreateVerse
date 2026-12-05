import { poolSources } from "@/lib/reviews/generate";
import { statsByBusiness } from "@/lib/reviews/store";
import { hasReviewQr } from "@/lib/reviews/types";
import { NO_STATS, ServiceNotTaken } from "../../parts";
import QrTab from "../../qr-tab";
import { clientFor, type ClientParams } from "../data";

export default async function ClientQrPage({ params }: ClientParams) {
  const { id } = await params;
  const { b, plan } = await clientFor(id);
  if (!hasReviewQr(b)) return <ServiceNotTaken id={id} service="Review QR" />;
  const [stats, sources] = await Promise.all([statsByBusiness(), poolSources()]);
  return <QrTab b={b} plan={plan} stats={stats[id] ?? NO_STATS} source={sources[id]} />;
}
