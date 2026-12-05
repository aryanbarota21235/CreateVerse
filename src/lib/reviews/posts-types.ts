export const POST_TEXT_LENGTH = 1500;
export const MAX_WAITING_POSTS = 60;

export type PostStatus = "scheduled" | "posting" | "posted" | "failed";

/** One photo post for a client's Google listing. The full photo is kept apart, under photoId. */
export interface GooglePost {
  id: string;
  createdAt: string;
  businessId: string;
  text: string;
  /** The day it goes out, "YYYY-MM-DD" (India). */
  date: string;
  status: PostStatus;
  /** Small preview picture (data URL) for the admin list. */
  thumb: string;
  /** Empty once the full photo has been cleared after posting. */
  photoId: string;
  /** True when the photo belongs to the client's photo library, so it is kept for other posts. */
  fromLibrary?: boolean;
  writtenBy: "admin" | "ai";
  postedAt: string | null;
  googleUrl: string;
  error: string;
}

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
