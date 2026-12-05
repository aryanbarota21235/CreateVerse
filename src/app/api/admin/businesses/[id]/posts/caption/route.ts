import { adminRoute, BadInput, body, str } from "@/lib/admin-api";
import { writeCaption } from "@/lib/reviews/google-posts";
import { getBusiness } from "@/lib/reviews/store";

export const maxDuration = 60;

/** Drafts the post text with AI. Nothing is saved or posted. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => {
    const business = await getBusiness((await params).id);
    if (!business) throw new BadInput("This client no longer exists.");
    return { text: await writeCaption(business, str((await body(req)).note, 300)) };
  });
}
