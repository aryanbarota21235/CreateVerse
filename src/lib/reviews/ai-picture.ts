import { BadInput } from "@/lib/admin-api";
import { whatItDoes } from "@/lib/categories";
import type { PostChannel } from "./posts-types";
import { isAllIndia, type ReviewBusiness } from "./types";

/*
 * AI-made pictures for posts, from Google's Gemini image models (the Interactions API).
 *
 *   GEMINI_API_KEY       the same key the review writer uses. Pictures are paid only: Google makes
 *                        none on the free tier, so billing must be on for the key.
 *   GEMINI_IMAGE_MODEL   optional. Default: the cheapest image model (about $0.034 a picture).
 *
 * Nothing is saved here. The admin sees the picture, and it is stored only when the post is scheduled.
 */
const DEFAULT_MODEL = "gemini-3.1-flash-lite-image";
const URL = "https://generativelanguage.googleapis.com/v1beta/interactions";

export const pictureAiConfigured = () => Boolean(process.env.GEMINI_API_KEY);

/** The first image anywhere in the answer. Google has moved it between shapes, so the whole answer is searched. */
function findImage(value: unknown): { data: string; mime: string } | null {
  if (!value || typeof value !== "object") return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findImage(item);
      if (found) return found;
    }
    return null;
  }
  const node = value as Record<string, unknown>;
  const mime = typeof node.mime_type === "string" ? node.mime_type : typeof node.mimeType === "string" ? node.mimeType : "";
  if (typeof node.data === "string" && node.data.length > 1000 && (node.type === "image" || mime.startsWith("image/"))) {
    return { data: node.data, mime: mime.startsWith("image/") ? mime : node.data.startsWith("iVBOR") ? "image/png" : "image/jpeg" };
  }
  for (const child of Object.values(node)) {
    const found = findImage(child);
    if (found) return found;
  }
  return null;
}

function refusal(status: number, message: string) {
  if (status === 404) return "Google has no picture model by that name. Check GEMINI_IMAGE_MODEL on the server.";
  if (status === 429 || /billing|quota|free tier|paid/i.test(message)) {
    return "Google will not make pictures with this key yet. Pictures are paid only: turn on billing for the Gemini key in Google AI Studio, then try again.";
  }
  if (status === 401 || status === 403) return "Google refused the Gemini key for pictures. Check GEMINI_API_KEY on the server.";
  return `Google could not make the picture${message ? `: ${message.slice(0, 140)}` : "."} Try again in a minute.`;
}

/** One picture for a post, as a data URL. `idea` is what it should show; without one it shows the business in general. */
export async function makePicture(business: ReviewBusiness, idea: string, channel: PostChannel = "google") {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new BadInput("AI pictures aren't set up yet (GEMINI_API_KEY on the server). Choose a photo instead.");
  const what = await whatItDoes(business.category);
  const prompt = [
    `A realistic photo for ${channel === "social" ? "an Instagram and Facebook" : "a Google Business Profile"} post by a business ${!business.city || isAllIndia(business.city) ? "" : `in ${business.city}, `}in India: ${what}.`,
    idea ? `It shows: ${idea.slice(0, 300).replace(/[\s.!?]+$/, "")}.` : "It shows something typical of this kind of business, the way a customer would see it.",
    "Natural light, sharp, looks like a real photo taken at the business with a good phone camera.",
    "No text, letters, numbers, prices, logos, watermarks or borders anywhere in the picture. No recognisable real people, and no brand names.",
  ].join(" ");

  let response: Response;
  try {
    response = await fetch(URL, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json", "Api-Revision": "2026-05-20" },
      body: JSON.stringify({
        model: process.env.GEMINI_IMAGE_MODEL || DEFAULT_MODEL,
        input: [{ type: "text", text: prompt }],
        response_format: { type: "image", mime_type: "image/jpeg", aspect_ratio: "5:4", image_size: "1K" },
      }),
      signal: AbortSignal.timeout(50_000),
    });
  } catch {
    throw new BadInput("The picture took too long, or Google could not be reached. Try again.");
  }
  const answer = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
  if (!response.ok) {
    console.error("[posts] AI picture refused", response.status, answer?.error?.message ?? "");
    throw new BadInput(refusal(response.status, answer?.error?.message ?? ""));
  }
  const image = findImage(answer);
  if (!image) throw new BadInput("The AI did not make a picture for this. Say what it should show in other words and try again.");
  return `data:${image.mime};base64,${image.data}`;
}
