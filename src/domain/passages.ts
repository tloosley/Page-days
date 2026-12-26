import { matchesText } from "./books";
import type { Checked } from "./progress";
import { count, formatNumber } from "./text";
import type { Book, Passage, PassageKind } from "./types";

export const PASSAGE_LABELS: Record<PassageKind, string> = {
  quote: "Quote",
  thought: "Thought",
};

export function countPassages(total: number): string {
  return count(total, "quote or thought", "quotes and thoughts");
}

/** Page order, with items that have no page last, and older ones first when level. */
export function comparePassages(a: Passage, b: Passage): number {
  if (a.page !== b.page) return (a.page ?? Infinity) - (b.page ?? Infinity);
  return a.createdAt.localeCompare(b.createdAt);
}

/** "Quote · page 12", or just "Thought" when it has no page. */
export function describePassage({ kind, page }: Passage): string {
  return page === undefined ? PASSAGE_LABELS[kind] : `${PASSAGE_LABELS[kind]} · page ${formatNumber(page)}`;
}

const EXCERPT_LENGTH = 40;

/** The start of the text on one line, to tell one item's buttons from another's. */
export function excerpt(text: string): string {
  const characters = [...text.trim().replace(/\s+/g, " ")];
  if (characters.length <= EXCERPT_LENGTH) return characters.join("");
  return `${characters.slice(0, EXCERPT_LENGTH).join("").trimEnd()}…`;
}

/**
 * Checks an optional page. Undefined means none was given, and null that it was not a whole
 * number. A page the item already had is always allowed, because the book's page count may
 * have been reduced since.
 */
export function checkPassagePage(
  book: Pick<Book, "totalPages">,
  page: number | null | undefined,
  saved?: number,
): Checked<number | undefined> {
  if (page === null) return { ok: false, error: "Enter a whole page number, or leave it empty." };
  if (page !== undefined && page !== saved && page > book.totalPages) {
    return { ok: false, error: `This book’s last page is ${formatNumber(book.totalPages)}.` };
  }
  return { ok: true, value: page };
}

export interface FoundPassage {
  passage: Passage;
  book: Book;
}

/** Items whose text, book title or author contain every word of the query, newest first. */
export function searchPassages(
  passages: readonly Passage[],
  books: readonly Book[],
  query: string,
): FoundPassage[] {
  const byId = new Map(books.map((book) => [book.id, book]));
  return passages
    .flatMap((passage): FoundPassage[] => {
      const book = byId.get(passage.bookId);
      return book && matchesText(`${passage.text} ${book.title} ${book.author ?? ""}`, query)
        ? [{ passage, book }]
        : [];
    })
    .sort((a, b) => b.passage.createdAt.localeCompare(a.passage.createdAt));
}
