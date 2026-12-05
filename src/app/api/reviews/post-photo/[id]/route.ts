import { postPhoto } from "@/lib/reviews/google-posts";

/** Public on purpose: Google fetches a post's photo from here when the post is published. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const photo = /^[0-9a-f-]{36}$/.test(id) ? await postPhoto(id) : null;
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400", "X-Robots-Tag": "noindex" } });
}
