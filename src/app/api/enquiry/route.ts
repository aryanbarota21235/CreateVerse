import { NextResponse } from "next/server";
import { createEnquiry } from "@/lib/admin-data";

/** Public: the site's enquiry forms post here, and the admin's Enquiries page lists what was saved. */

const str = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, max) : "");

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ success: false, error: "Invalid request." }, { status: 400 });
  }

  const name = str(body.name, 100);
  const phone = str(body.phone, 30);
  if (!name) return NextResponse.json({ success: false, error: "Client name is required." }, { status: 400 });
  if (!phone) return NextResponse.json({ success: false, error: "Phone number / WhatsApp is required." }, { status: 400 });

  try {
    await createEnquiry({
      name,
      phone,
      email: str(body.email, 120),
      company: str(body.company, 120),
      service: str(body.service, 120) || "General Consultation",
      budget: str(body.budget, 60) || "Flexible / Not Specified",
      source: str(body.source, 200) || "Direct API Intake",
      channel: str(body.channel, 60) || "Direct Traffic",
      message: str(body.message, 2000),
      status: "New",
      notes: "",
    });
  } catch (e) {
    // Never blocks the visitor; the form's own copy and WhatsApp still reach the team.
    console.error("[enquiry] Could not store an enquiry:", e instanceof Error ? e.message : e);
  }
  return NextResponse.json({ success: true }, { status: 201 });
}
