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
  writtenBy: "admin" | "ai";
  postedAt: string | null;
  googleUrl: string;
  error: string;
}
