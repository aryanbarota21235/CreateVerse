import type { ReactNode } from "react";
import ClientHead from "../client-head";
import { clientFor, type ClientParams } from "./data";

export async function generateMetadata({ params }: ClientParams) {
  return { title: (await clientFor((await params).id)).b.name };
}

/* One client, one page: the header and tabs stay, the tab under them changes. */
export default async function ClientLayout({ children, params }: ClientParams & { children: ReactNode }) {
  const { b, replyStatus } = await clientFor((await params).id);
  return (
    <>
      <ClientHead b={b} replyStatus={replyStatus} />
      <div className="mt-4 space-y-4">{children}</div>
    </>
  );
}
