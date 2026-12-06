import { usesGoogle } from "@/lib/reviews/types";
import { ServiceNotTaken } from "../../parts";
import PerformanceTab from "../../performance-tab";
import { clientFor, type ClientParams } from "../data";

export default async function ClientPerformancePage({ params }: ClientParams) {
  const { id } = await params;
  const { b } = await clientFor(id);
  if (!usesGoogle(b)) return <ServiceNotTaken id={id} service="Auto-replies or Google posts" />;
  return <PerformanceTab b={b} />;
}
