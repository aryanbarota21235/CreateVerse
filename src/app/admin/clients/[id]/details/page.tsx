import DetailsTab from "../../details-tab";
import { clientFor, type ClientParams } from "../data";

export default async function ClientDetailsPage({ params }: ClientParams) {
  const { b, plans } = await clientFor((await params).id);
  return <DetailsTab b={b} plans={plans} />;
}
