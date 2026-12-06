import type { ReactNode } from "react";
import ClientHead from "../client-head";
import { clientFor, type ClientParams } from "./data";
import { isAdmin } from "@/lib/admin-auth";

export async function generateMetadata({ params }: ClientParams) {
  // The title is made before the sign-in screen is decided, so a signed-out visitor gets no client name.
  if (!(await isAdmin())) return {};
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
