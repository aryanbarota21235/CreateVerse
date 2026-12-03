import { listPlans } from "@/lib/admin-data";
import { storageLabel } from "@/lib/db";
import { listBusinesses, statsByBusiness } from "@/lib/reviews/store";
import { providerNames } from "@/lib/reviews/ai";
import { replyStatusByBusiness } from "@/lib/reviews/auto-replies";
import { poolSources } from "@/lib/reviews/generate";
import ClientsView from "./clients-view";

export const metadata = { title: "Clients" };

export default async function ClientsPage() {
  const [businesses, stats, plans, sources] = await Promise.all([listBusinesses(), statsByBusiness(), listPlans(), poolSources()]);
  return (
    <ClientsView
      businesses={businesses}
      replyStatuses={await replyStatusByBusiness(businesses)}
      stats={stats}
      plans={plans}
      aiProviders={providerNames()}
      sources={sources}
      storage={storageLabel()}
    />
  );
}
