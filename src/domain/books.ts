import { BOOK_STATUSES, type Book, type BookStatus, type Rating, type Session } from "./types";
import { compareSessions, currentPage, latestSession } from "./progress";

export const STATUS_LABELS: Record<BookStatus, string> = {
  reading: "Reading",
  want: "Want to read",
  paused: "Paused",
  finished: "Finished",
  abandoned: "Abandoned",
};

/** Spine colours. Each has at least 4.5:1 contrast with white text. */
export const BOOK_COLOURS = {
  moss: { label: "Moss", hex: "#4f6f3a" },
  teal: { label: "Teal", hex: "#2f6f6d" },
  slate: { label: "Slate", hex: "#4a6076" },
  ink: { label: "Ink", hex: "#3f3d56" },
  plum: { label: "Plum", hex: "#76476b" },
  brick: { label: "Brick", hex: "#9a3b3b" },
  clay: { label: "Clay", hex: "#99502c" },
  ochre: { label: "Ochre", hex: "#856112" },
} as const;

export type BookColour = keyof typeof BOOK_COLOURS;
export const BOOK_COLOUR_KEYS = Object.keys(BOOK_COLOURS) as BookColour[];

export function isBookColour(value: unknown): value is BookColour {
  return typeof value === "string" && Object.hasOwn(BOOK_COLOURS, value);
}

export function colourHex(key: string): string {
  return BOOK_COLOURS[isBookColour(key) ? key : "moss"].hex;
}

/** "4½ out of 5" */
export function describeRating(rating: Rating): string {
  return `${Math.floor(rating)}${rating % 1 ? "½" : ""} out of 5`;
}

/** Books that pages can be logged against. */
export function isLoggable(book: Book): boolean {
  return book.status === "reading" || book.status === "want" || book.status === "paused";
}

export function sessionsByBook(sessions: readonly Session[]): Map<string, Session[]> {
  const groups = new Map<string, Session[]>();
  for (const session of sessions) {
    const group = groups.get(session.bookId);
    if (group) group.push(session);
    else groups.set(session.bookId, [session]);
  }
  return groups;
}

/** Most recently read first; books with no entries follow, newest first. */
export function sortByRecentlyRead(
  books: readonly Book[],
  sessions: ReadonlyMap<string, readonly Session[]>,
): Book[] {
  return books
    .map((book) => ({ book, latest: latestSession(sessions.get(book.id) ?? []) }))
    .sort((a, b) => {
      if (a.latest && b.latest) return compareSessions(b.latest, a.latest);
      if (a.latest || b.latest) return a.latest ? -1 : 1;
      return a.book.createdAt < b.book.createdAt ? 1 : -1;
    })
    .map(({ book }) => book);
}

/** The book to offer first when logging: being read, not yet at its last page, and most recently read. */
export function bookToLog(
  books: readonly Book[],
  sessions: ReadonlyMap<string, readonly Session[]>,
): Book | undefined {
  const choices = sortByRecentlyRead(books.filter(isLoggable), sessions);
  const unread = choices.filter((book) => currentPage(book, sessions.get(book.id) ?? []) < book.totalPages);
  return unread.find((book) => book.status === "reading") ?? unread[0] ?? choices[0];
}

function searchable(text: string): string {
  return (
    text
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      // Copied text often has curly quotation marks where the reader types straight ones.
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
      .toLowerCase()
  );
}

/** True when every word of the query appears in the text, whatever its accents and case. */
export function matchesText(text: string, query: string): boolean {
  const target = searchable(text);
  return searchable(query).split(/\s+/).every((word) => target.includes(word));
}

export function matchesSearch(book: Book, query: string): boolean {
  return matchesText(`${book.title} ${book.author ?? ""}`, query);
}

export const BOOK_SORTS = {
  recent: "Recent",
  oldest: "Oldest",
  rating: "Top rated",
  title: "Title",
  author: "Author",
} as const;
export type BookSort = keyof typeof BOOK_SORTS;

export const BOOK_FILTERS = {
  all: { label: "All books", minimum: 0 },
  four: { label: "4+ stars", minimum: 4 },
  five: { label: "5 stars", minimum: 5 },
} as const;
export type BookFilter = keyof typeof BOOK_FILTERS;

export function matchesFilter(book: Book, filter: BookFilter): boolean {
  return (book.rating ?? 0) >= BOOK_FILTERS[filter].minimum;
}

const compareText = new Intl.Collator("en-GB", { sensitivity: "base", numeric: true }).compare;
const titleKey = (book: Book) => book.title.trim().replace(/^(the|an|a)\s+(?=\S)/i, "");
const surname = (book: Book) => book.author?.trim().split(/\s+/).at(-1) ?? "";

/** Reorders books that are already in order of most recent, which settles any ties. */
function sortBooks(recent: Book[], sort: BookSort): Book[] {
  const byTitle = (a: Book, b: Book) => compareText(titleKey(a), titleKey(b));
  switch (sort) {
    case "recent":
      return recent;
    case "oldest":
      return recent.toReversed();
    case "rating":
      return recent.toSorted((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    case "title":
      return recent.toSorted(byTitle);
    case "author":
      return recent.toSorted(
        (a, b) =>
          Number(!a.author) - Number(!b.author) ||
          compareText(surname(a), surname(b)) ||
          compareText(a.author ?? "", b.author ?? "") ||
          byTitle(a, b),
      );
  }
}

export function groupByStatus(
  books: readonly Book[],
  sessions: ReadonlyMap<string, readonly Session[]>,
  sort: BookSort = "recent",
): { status: BookStatus; books: Book[] }[] {
  const sorted = sortByRecentlyRead(books, sessions);
  return BOOK_STATUSES.map((status) => {
    const group = sorted.filter((book) => book.status === status);
    if (status === "finished") {
      group.sort((a, b) => (b.finishedOn ?? "").localeCompare(a.finishedOn ?? ""));
    }
    return { status, books: sortBooks(group, sort) };
  }).filter((group) => group.books.length > 0);
}
