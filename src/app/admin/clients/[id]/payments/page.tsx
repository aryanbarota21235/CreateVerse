import { listPayments } from "@/lib/reviews/store";
import PaymentsTab from "../../payments-tab";
import { clientFor, type ClientParams } from "../data";

export default async function ClientPaymentsPage({ params }: ClientParams) {
  const { id } = await params;
  const { b, plans } = await clientFor(id);
  const payments = (await listPayments(id)).sort((x, y) => y.paidOn.localeCompare(x.paidOn) || y.createdAt.localeCompare(x.createdAt));
  // A new service or plan starts the payment form again, filled in from that plan.
  return <PaymentsTab key={`${b.offering}:${b.planId}`} b={b} plans={plans} payments={payments} />;
}
