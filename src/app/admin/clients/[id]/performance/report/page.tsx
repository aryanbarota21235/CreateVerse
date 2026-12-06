import { notFound } from "next/navigation";
import { usesGoogle } from "@/lib/reviews/types";
import { ServiceNotTaken } from "../../../parts";
import ClientReport from "../../../client-report";
import { clientFor, type ClientParams } from "../../data";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The Performance page as a plain report for the client, to save as a PDF and send. */
export default async function ClientReportPage({ params, searchParams }: ClientParams & { searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const { b } = await clientFor(id);
  if (!usesGoogle(b)) return <ServiceNotTaken id={id} service="Auto-replies or Google posts" />;
  const query = await searchParams;
  const [from, to, cfrom, cto] = ["from", "to", "cfrom", "cto"].map((k) => (DAY.test(query[k] ?? "") ? query[k]! : ""));
  if (!from || !to || from > to) notFound();
  return <ClientReport b={b} from={from} to={to} cfrom={cfrom && cto && cfrom <= cto ? cfrom : ""} cto={cfrom && cto && cfrom <= cto ? cto : ""} />;
}
