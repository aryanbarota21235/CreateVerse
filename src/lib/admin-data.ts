import * as db from "@/lib/db";
import { WEBSITE_SERVICES, offeringOf, servicesOfOffering, type Enquiry, type Plan, type Signup } from "@/lib/reviews/types";

/* Plans, review sign-ups and website enquiries, on the shared document store. */

// ---------- plans ----------

/** Fills fields added after a plan was first saved. Plans from before bundles name one "offering". */
const normalizePlan = (p: Plan): Plan => {
  const services = p.services?.length ? p.services : servicesOfOffering(p.offering);
  return { ...p, services, offering: offeringOf(services), features: p.features ?? [], popular: p.popular ?? false, description: p.description ?? "" };
};

export const listPlans = async () => (await db.list<Plan>("plans")).map(normalizePlan);

/** Plans on sale on the website: every live plan made only of services the website sells (Instagram and Facebook is not one yet). */
export async function listActivePlans(): Promise<Plan[]> {
  return (await listPlans()).filter((p) => p.active && p.services.every((s) => WEBSITE_SERVICES.includes(s))).sort((a, b) => a.priceInr - b.priceInr);
}

export const createPlan = (p: Omit<Plan, "id" | "createdAt">) => db.insert<Plan>("plans", p);
export const updatePlan = (id: string, p: Partial<Omit<Plan, "id" | "createdAt">>) => db.update<Plan>("plans", id, p);
export const deletePlan = (id: string) => db.remove("plans", id);

// ---------- sign-ups ----------

export const listSignups = () => db.list<Signup>("signups");
export const getSignup = (id: string) => db.get<Signup>("signups", id);
export const createSignup = (s: Omit<Signup, "id" | "createdAt">) => db.insert<Signup>("signups", s);
export const updateSignup = (id: string, s: Partial<Omit<Signup, "id" | "createdAt">>) => db.update<Signup>("signups", id, s);
export const deleteSignup = (id: string) => db.remove("signups", id);

// ---------- website enquiries ----------

export const listEnquiries = () => db.list<Enquiry>("enquiries");
export const createEnquiry = (e: Omit<Enquiry, "id" | "createdAt">) => db.insert<Enquiry>("enquiries", e);
export const updateEnquiry = (id: string, e: Partial<Omit<Enquiry, "id" | "createdAt">>) => db.update<Enquiry>("enquiries", id, e);
export const deleteEnquiry = (id: string) => db.remove("enquiries", id);

