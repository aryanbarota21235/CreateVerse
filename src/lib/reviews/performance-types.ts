/** What a listing got in one calendar month, from Google, with our own work beside it. */
export interface MonthNumbers {
  /** "YYYY-MM" */
  month: string;
  /** Times the listing was shown on Google Search and Maps. */
  views: number;
  calls: number;
  directions: number;
  website: number;
  messages: number;
  bookings: number;
  /** Replies our auto-replies posted and Google posts we sent in that month. */
  replies: number;
  posts: number;
}

export interface SearchedWord {
  keyword: string;
  count: number;
  /** True when Google gives only "fewer than `count`", which it does for rarely searched words. */
  under: boolean;
}

export interface PerformanceReport {
  /** The last six full months, oldest first. */
  months: MonthNumbers[];
  /** The month the searched words are for (the newest month Google has them for), and the words, most searched first. */
  wordsMonth: string;
  words: SearchedWord[];
  /** Set when Google would not give the searched words, so the rest still shows. */
  wordsProblem: string;
}

/** Calls, direction requests, website clicks, messages and bookings: people who did something, not only looked. */
export const leadsOf = (m: MonthNumbers) => m.calls + m.directions + m.website + m.messages + m.bookings;

export const monthName = (month: string, long = false) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: long ? "long" : "short", year: long ? "numeric" : "2-digit", timeZone: "UTC" });
