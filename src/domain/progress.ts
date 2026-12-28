import type { Book, LocalDate, Session } from "./types";
import { formatDate, isLocalDate } from "./dates";
import { count, formatNumber } from "./text";

/** A typing slip such as the year 1026 would otherwise make the grid centuries long. */
export const EARLIEST_ENTRY_DATE: LocalDate = "2000-01-01";

type PageRange = Pick<Book, "startPage" | "totalPages">;

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export function sumPages(sessions: readonly Pick<Session, "pages">[]): number {
  return sessions.reduce((sum, session) => sum + session.pages, 0);
}

export function currentPage(
  book: Pick<Book, "startPage">,
  sessions: readonly Pick<Session, "pages">[],
): number {
  return book.startPage + sumPages(sessions);
}

/** Checks a page count against the page the book would be on without this entry. */
export function checkPages(book: PageRange, pageBefore: number, pages: number | null): Checked<number> {
  if (pages === null || pages < 1) return fail("Enter a whole number of pages, 1 or more.");
  const left = book.totalPages - pageBefore;
  if (left <= 0) return fail(`This book is already at its last page, ${formatNumber(book.totalPages)}.`);
  if (pages > left) {
    return fail(
      `That goes past the last page. There ${left === 1 ? "is" : "are"} ${count(left, "page")} left of ${formatNumber(book.totalPages)}.`,
    );
  }
  return { ok: true, value: pages };
}

/** Turns "I'm now on page N" into a number of pages read. */
export function pagesFromNowOnPage(
  book: PageRange,
  current: number,
  entered: number | null,
): Checked<number> {
  if (current >= book.totalPages) return checkPages(book, current, 1);
  if (entered === null) return fail("Enter a page number.");
  if (entered > book.totalPages) {
    return fail(`This book’s last page is ${formatNumber(book.totalPages)}.`);
  }
  if (entered <= current) {
    return fail(`Enter a page after ${formatNumber(current)}, the page you are on now.`);
  }
  return { ok: true, value: entered - current };
}

/** The page the book was on at the end of a day. */
export function pageOn(
  book: Pick<Book, "startPage">,
  sessions: readonly Session[],
  date: LocalDate,
): number {
  return currentPage(book, sessions.filter((session) => session.date <= date));
}

/** What a new entry's number means: the page reached, or the number of pages read. */
export type EntryMode = "page" | "pages";

export interface EntryPlan {
  pages: number;
  /** The page the new entry's pages are counted from. */
  from: number;
  /** The next entry, when pages move to or from it, and how many it is left with. */
  moved?: { session: Session; left: number };
}

/** Works out what a new entry would save, both for the preview and when saving. */
export function planEntry(
  book: PageRange,
  sessions: readonly Session[],
  entry: { mode: EntryMode; amount: number | null; date: LocalDate },
  today: LocalDate,
): Checked<EntryPlan> {
  const date = checkEntryDate(entry.date, today);
  if (!date.ok) return date;
  if (entry.mode === "page" && entry.date < today) {
    return planReachedPage(book, sessions, entry.date, entry.amount);
  }
  const from = currentPage(book, sessions);
  const pages =
    entry.mode === "page"
      ? pagesFromNowOnPage(book, from, entry.amount)
      : checkPages(book, from, entry.amount);
  return pages.ok ? { ok: true, value: { pages: pages.value, from } } : pages;
}

/**
 * Turns "I reached page N" on a past date into pages. With a later entry, those pages
 * were counted on its day by mistake, so they come out of it and every later position
 * stays the same.
 */
function planReachedPage(
  book: PageRange,
  sessions: readonly Session[],
  date: LocalDate,
  entered: number | null,
): Checked<EntryPlan> {
  const from = pageOn(book, sessions, date);
  if (entered !== null && entered <= from && from < book.totalPages) {
    return fail(
      `Enter a page after ${formatNumber(from)}, the page you had reached by ${formatDate(date)}.`,
    );
  }
  const [next] = sessions.filter((session) => session.date > date).sort(compareSessions);
  if (!next || entered === null) {
    const pages = pagesFromNowOnPage(book, from, entered);
    return pages.ok ? { ok: true, value: { pages: pages.value, from } } : pages;
  }
  return moveToOrFromNext(from, entered - from, next, 0);
}

/**
 * Lets the next entry give up or take on pages, so that every later position stays the same.
 * `released` is what the changed entry had before.
 */
function moveToOrFromNext(
  from: number,
  pages: number,
  next: Session,
  released: number,
): Checked<EntryPlan> {
  const available = next.pages + released;
  const left = available - pages;
  if (left >= 1) {
    return { ok: true, value: { pages, from, moved: left === next.pages ? undefined : { session: next, left } } };
  }
  const reached = from + available;
  const nextEntry = `Your next entry reached page ${formatNumber(reached)} on ${formatDate(next.date)}`;
  return fail(
    available === 1
      ? `${nextEntry} and is only 1 page, so there are no pages to move from it.`
      : `The highest page you can enter is ${formatNumber(reached - 1)}. ${nextEntry} and has to keep at least 1 page.`,
  );
}

/** Works out what editing an entry would save, both for the preview and when saving. */
export function planEdit(
  book: PageRange,
  sessions: readonly Session[],
  changed: Session,
  edit: { mode: EntryMode; amount: number | null; date: LocalDate },
  today: LocalDate,
): Checked<EntryPlan> {
  if (edit.date !== changed.date) {
    const date = checkEntryDate(edit.date, today);
    if (!date.ok) return date;
  }
  const others = sessions.filter((session) => session.id !== changed.id).sort(compareSessions);
  const place = { ...changed, date: edit.date };
  const from = currentPage(book, others.filter((session) => compareSessions(session, place) < 0));
  const { amount } = edit;
  if (edit.mode === "pages") {
    const pages = checkPages(book, currentPage(book, others), amount);
    return pages.ok ? { ok: true, value: { pages: pages.value, from } } : pages;
  }
  if (amount === null) return fail("Enter a page number.");
  if (amount > book.totalPages) return fail(`This book’s last page is ${formatNumber(book.totalPages)}.`);
  if (amount <= from) {
    return fail(`Enter a page after ${formatNumber(from)}, where this entry starts.`);
  }
  const next = others.find((session) => compareSessions(session, place) > 0);
  return next
    ? moveToOrFromNext(from, amount - from, next, changed.pages)
    : { ok: true, value: { pages: amount - from, from } };
}

/** The page the book was on after each entry, by entry id. */
export function pagesReached(
  book: Pick<Book, "startPage">,
  sessions: readonly Session[],
): Map<string, number> {
  let page = book.startPage;
  return new Map(
    [...sessions].sort(compareSessions).map((session) => [session.id, (page += session.pages)]),
  );
}

export function checkEntryDate(date: LocalDate, today: LocalDate): Checked<LocalDate> {
  if (!isLocalDate(date)) return fail("Enter a date.");
  if (date > today) return fail("The date can’t be in the future.");
  if (date < EARLIEST_ENTRY_DATE) return fail("Enter a date in 2000 or later.");
  return { ok: true, value: date };
}

export interface PageRangeErrors {
  totalPages?: string;
  startPage?: string;
}

/** Checks a book's page range, including against the pages already logged for it. */
export function checkPageRange(
  totalPages: number | null,
  startPage: number | null,
  loggedPages: number,
): PageRangeErrors {
  if (totalPages === null || totalPages < 1) {
    return { totalPages: "Enter the number of pages, 1 or more." };
  }
  if (startPage === null) return { startPage: "Enter a page number, or 0 to start at the beginning." };
  if (startPage >= totalPages) {
    return { startPage: "The starting page must be before the last page." };
  }
  if (startPage + loggedPages > totalPages) {
    const reached = startPage + loggedPages;
    return {
      totalPages: `Your entries for this book add up to ${count(loggedPages, "page")}. Starting from page ${formatNumber(startPage)}, that reaches page ${formatNumber(reached)}, which is past ${formatNumber(totalPages)}. Edit or delete entries first, or use a different page count or starting page.`,
    };
  }
  return {};
}

/** The book as it should be once an entry with this date exists. */
export function withStartDate(book: Book, entryDate: LocalDate, earlier: readonly Session[] = []): Book {
  if (book.startedOn && book.startedOn <= entryDate) return book;
  // A cleared start date must not land after entries the book already has.
  const first = book.startedOn ? undefined : earliestDate(earlier);
  return { ...book, startedOn: first && first < entryDate ? first : entryDate };
}

/** Logging against a book that is not being read starts, or resumes, it. */
export function afterLogging(book: Book, entryDate: LocalDate, earlier: readonly Session[] = []): Book {
  const started = withStartDate(book, entryDate, earlier);
  return started.status === "want" || started.status === "paused"
    ? { ...started, status: "reading" }
    : started;
}

/**
 * The book after one of its entries is edited or deleted.
 *
 * - The start date follows an entry that set it, so that correcting a mistyped date
 *   does not leave the wrong start date behind.
 * - A finished book that no longer reaches its last page is being read again. One that
 *   was finished early, before its last page, stays finished.
 * - A finish date is never earlier than the last entry.
 */
export function afterEntryChanged(
  book: Book,
  changed: Session,
  before: readonly Session[],
  after: readonly Session[],
): Book {
  let next = book;
  const first = earliestDate(after);
  if (book.startedOn && (book.startedOn === changed.date || (first && first < book.startedOn))) {
    if (first !== book.startedOn) next = { ...next, startedOn: first };
  }
  if (book.status !== "finished") return next;
  const wasComplete = currentPage(book, before) >= book.totalPages;
  if (wasComplete && currentPage(book, after) < book.totalPages) {
    return { ...next, status: "reading", finishedOn: undefined };
  }
  const last = latestSession(after)?.date;
  if (book.finishedOn && last && last > book.finishedOn) next = { ...next, finishedOn: last };
  return next;
}

export function earliestDate(sessions: readonly Session[]): LocalDate | undefined {
  let earliest: LocalDate | undefined;
  for (const { date } of sessions) if (!earliest || date < earliest) earliest = date;
  return earliest;
}

export function latestSession(sessions: readonly Session[]): Session | undefined {
  let latest: Session | undefined;
  for (const session of sessions) {
    if (!latest || compareSessions(session, latest) > 0) latest = session;
  }
  return latest;
}

/** Oldest first; entries on one day are in the order they were added. */
export function compareSessions(a: Session, b: Session): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id === b.id ? 0 : a.id < b.id ? -1 : 1;
}
