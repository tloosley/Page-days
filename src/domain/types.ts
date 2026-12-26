/** A calendar date, `YYYY-MM-DD`, in the device's local time zone. */
export type LocalDate = string;

export const BOOK_STATUSES = ["reading", "want", "paused", "finished", "abandoned"] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];

export type Rating = 1 | 2 | 3 | 4 | 5;

export interface Book {
  id: string;
  title: string;
  author?: string;
  totalPages: number;
  startPage: number;
  status: BookStatus;
  colour: string;
  startedOn?: LocalDate;
  finishedOn?: LocalDate;
  rating?: Rating;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Session {
  id: string;
  bookId: string;
  date: LocalDate;
  pages: number;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export const PASSAGE_KINDS = ["quote", "thought"] as const;
export type PassageKind = (typeof PASSAGE_KINDS)[number];

/** Something kept from a book: words copied from it, or the reader's own about it. */
export interface Passage {
  id: string;
  bookId: string;
  kind: PassageKind;
  text: string;
  page?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Goal {
  effectiveFrom: LocalDate;
  pagesPerDay: number;
}

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export interface Settings {
  id: "settings";
  yearlyBookGoal?: number;
  theme: Theme;
  lastBackupAt?: string;
  /** Quotes and thoughts are optional, and off unless this is true. */
  showPassages?: boolean;
}

export interface AppData {
  books: Book[];
  sessions: Session[];
  passages: Passage[];
  goals: Goal[];
  settings: Settings;
}

export const DEFAULT_PAGES_PER_DAY = 20;
export const DEFAULT_SETTINGS: Settings = { id: "settings", theme: "system" };
