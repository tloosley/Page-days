import { compareSessions, pagesReached } from "./progress";
import type { Book, Session } from "./types";

const HEADINGS = ["Date", "Title", "Author", "Pages read", "Page reached", "Total pages", "Note"];

function cell(value: string | number): string {
  if (typeof value === "number") return String(value);
  // A spreadsheet would run text that starts like a formula, such as a note beginning with a dash.
  const text = /^[=+\-@]/.test(value) ? ` ${value}` : value;
  return /[",\r\n]|^\s/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Every entry as a row of a CSV file, oldest first. */
export function readingLogCsv(
  books: readonly Book[],
  sessionsByBook: ReadonlyMap<string, readonly Session[]>,
): string {
  const rows = books
    .flatMap((book) => {
      const sessions = sessionsByBook.get(book.id) ?? [];
      const pages = pagesReached(book, sessions);
      return sessions.map((session) => ({ book, session, page: pages.get(session.id) ?? 0 }));
    })
    .sort((a, b) => compareSessions(a.session, b.session))
    .map(({ book, session, page }) => [
      session.date,
      book.title,
      book.author ?? "",
      session.pages,
      page,
      book.totalPages,
      session.note ?? "",
    ]);
  // Excel needs the mark at the start to read accents correctly.
  return `\uFEFF${[HEADINGS, ...rows].map((row) => `${row.map(cell).join(",")}\r\n`).join("")}`;
}
