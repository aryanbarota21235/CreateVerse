import sharp from "sharp";
import { postPhoto } from "@/lib/reviews/google-posts";

/**
 * Instagram takes photos between 4:5 (tall) and 1.91:1 (wide), 320 to 1440 wide. A photo outside that
 * is cut to the nearest allowed shape around its middle, the way the Instagram app does it.
 */
async function forInstagram(photo: Buffer) {
  const image = sharp(photo).rotate();
  const { width = 0, height = 0 } = await image.metadata();
  if (!width || !height) return photo;
  const ratio = width / height;
  const cut = ratio < 0.8 ? { width, height: Math.round(width / 0.8) } : ratio > 1.91 ? { width: Math.round(height * 1.91), height } : { width, height };
  const wide = Math.min(1440, Math.max(320, cut.width));
  // One resize only: sharp keeps just the last one, so the cut and the final size go together.
  return image.resize(wide, Math.round((cut.height * wide) / cut.width), { fit: "cover", position: "centre" }).jpeg({ quality: 88 }).toBuffer();
}

/** Public on purpose: Google, Facebook and Instagram fetch a post's photo from here when the post is published. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const stored = /^[0-9a-f-]{36}$/.test(id) ? await postPhoto(id) : null;
  if (!stored) return new Response("Not found", { status: 404 });
  const photo = new URL(req.url).searchParams.get("fit") === "instagram" ? await forInstagram(stored).catch(() => stored) : stored;
  return new Response(new Uint8Array(photo), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400", "X-Robots-Tag": "noindex" } });
}
