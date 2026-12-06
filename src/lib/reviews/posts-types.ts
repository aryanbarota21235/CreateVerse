export const POST_TEXT_LENGTH = 1500;
export const MAX_WAITING_POSTS = 60;

export type PostStatus = "scheduled" | "posting" | "posted" | "failed";
/** Where a post goes: the Google listing, or Instagram and the Facebook Page together. */
export type PostChannel = "google" | "social";
export const channelOf = (post: { channel?: PostChannel }): PostChannel => post.channel ?? "google";

/**
 * One post for a client's Google listing: a photo with text, a photo alone (empty `text`) or text alone
 * (empty `thumb`). The full photo is kept apart, under photoId.
 */
export interface GooglePost {
  id: string;
  createdAt: string;
  businessId: string;
  /** Missing on Google posts, which were the only kind at first. */
  channel?: PostChannel;
  text: string;
  /** The day it goes out, "YYYY-MM-DD" (India). */
  date: string;
  status: PostStatus;
  /** Small preview picture (data URL) for the admin list. Empty for a text-only post. */
  thumb: string;
  /** Empty once the full photo has been cleared after posting. */
  photoId: string;
  /** True when the photo belongs to the client's photo library, so it is kept for other posts. */
  fromLibrary?: boolean;
  writtenBy: "admin" | "ai";
  /** True when the picture was made by AI, not taken at the business. */
  aiPicture?: boolean;
  postedAt: string | null;
  googleUrl: string;
  /** Instagram and Facebook: the link of each place the post has reached. A retry sends only what is missing. */
  sent?: { facebook?: string; instagram?: string };
  error: string;
}

export const POST_KINDS = ["photo-text", "photo", "text"] as const;
export type PostKind = (typeof POST_KINDS)[number];
export const POST_KIND_NAME: Record<PostKind, string> = { "photo-text": "Photo + text", photo: "Photo only", text: "Text only" };
/** Instagram shows nothing without a picture, so an Instagram and Facebook post always has a photo. */
export const kindsFor = (channel: PostChannel): readonly PostKind[] => (channel === "social" ? ["photo-text", "photo"] : POST_KINDS);
export const postKind = (post: Pick<GooglePost, "text" | "thumb">): PostKind => (!post.thumb ? "text" : !post.text ? "photo" : "photo-text");

export const MAX_LIBRARY_PHOTOS = 40;
export const MAX_AI_POSTS = 15;
/** Days between AI-made posts. */
export const POST_GAPS = [1, 2, 3, 7] as const;

/** One photo in a client's library. AI-made posts take the least used photo next. */
export interface LibraryPhoto {
  id: string;
  createdAt: string;
  businessId: string;
  photoId: string;
  thumb: string;
  uses: number;
}
