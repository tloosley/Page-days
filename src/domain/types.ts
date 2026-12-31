/** A calendar date, `YYYY-MM-DD`, in the device's local time zone. */
export type LocalDate = string;

export const BOOK_STATUSES = ["reading", "want", "paused", "finished", "abandoned"] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];

export const RATINGS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5] as const;
export type Rating = (typeof RATINGS)[number];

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

/** A word met in a book, with what it means once the reader has looked it up. */
export interface Word {
  id: string;
  bookId: string;
  word: string;
  meaning?: string;
  page?: number;
  createdAt: string;
  updatedAt: string;
}

/** A number of books to read of a kind the reader decides, such as "Three classics". */
export interface Challenge {
  id: string;
  title: string;
  target: number;
  /** Books put towards it. Each counts once it is finished. */
  bookIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Goal {
  effectiveFrom: LocalDate;
  pagesPerDay: number;
}

/** Books to finish in a year, from `fromYear` until a later goal. Null means no goal. */
export interface BookGoal {
  fromYear: number;
  books: number | null;
}

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const PAGE_LENGTH_IDS = ["paper", "foot", "metre", "100-metres", "kilometre", "mile"] as const;
export type PageLength = (typeof PAGE_LENGTH_IDS)[number];

export interface Settings {
  id: "settings";
  bookGoals?: BookGoal[];
  /** Optional goals beside the daily one, which alone sets the shades of the grid. */
  weeklyPages?: number;
  monthlyPages?: number;
  theme: Theme;
  lastBackupAt?: string;
  /** Quotes and thoughts are optional, and off unless this is true. */
  showPassages?: boolean;
  /** How long a page counts as in the reading journey. */
  pageLength?: PageLength;
}

export interface AppData {
  books: Book[];
  sessions: Session[];
  passages: Passage[];
  words: Word[];
  challenges: Challenge[];
  goals: Goal[];
  settings: Settings;
}

export const DEFAULT_PAGES_PER_DAY = 20;
export const DEFAULT_SETTINGS: Settings = { id: "settings", theme: "system" };
