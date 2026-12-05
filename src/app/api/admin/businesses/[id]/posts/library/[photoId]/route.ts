import { adminRoute, BadInput } from "@/lib/admin-api";
import { deleteLibraryPhoto } from "@/lib/reviews/google-posts";
import { getBusiness } from "@/lib/reviews/store";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; photoId: string }> }) {
  return adminRoute(async () => {
    const { id, photoId } = await params;
    const business = await getBusiness(id);
    if (!business) throw new BadInput("This client no longer exists.");
    await deleteLibraryPhoto(business, photoId);
  });
}
