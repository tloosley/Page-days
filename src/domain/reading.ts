import type { Book, LocalDate, Session } from "./types";
import { addDays, dateParts, daysBetween, startOfMonth, startOfWeek, startOfYear, weekdayIndex } from "./dates";
import { earliestDate, sumPages } from "./progress";

export function pagesByDate(sessions: readonly Session[]): Map<LocalDate, number> {
  const totals = new Map<LocalDate, number>();
  for (const { date, pages } of sessions) totals.set(date, (totals.get(date) ?? 0) + pages);
  return totals;
}

export function currentStreak(totals: ReadonlyMap<LocalDate, number>, today: LocalDate): number {
  const read = (date: LocalDate) => (totals.get(date) ?? 0) > 0;
  let day = read(today) ? today : addDays(today, -1);
  let streak = 0;
  while (read(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

export function longestStreak(totals: ReadonlyMap<LocalDate, number>, today: LocalDate): number {
  const days = [...totals].filter(([date, pages]) => pages > 0 && date <= today).map(([date]) => date);
  days.sort();
  let longest = 0;
  let run = 0;
  let previous: LocalDate | undefined;
  for (const day of days) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  return longest;
}

export interface Rhythm {
  daysRead: number;
  days: number;
}

const RHYTHM_DAYS = 28;
const SHORTEST_RHYTHM = 3;

/**
 * How many recent days had reading, which one missed day barely changes. Like the
 * streak, today counts only once it has pages. Null until there is something to say.
 */
export function readingRhythm(
  totals: ReadonlyMap<LocalDate, number>,
  firstEntry: LocalDate | undefined,
  today: LocalDate,
): Rhythm | null {
  if (!firstEntry) return null;
  const read = (date: LocalDate) => (totals.get(date) ?? 0) > 0;
  const end = read(today) ? today : addDays(today, -1);
  const days = Math.min(RHYTHM_DAYS, daysBetween(firstEntry, end) + 1);
  if (days < SHORTEST_RHYTHM) return null;
  let daysRead = 0;
  for (let ago = 0; ago < days; ago += 1) if (read(addDays(end, -ago))) daysRead += 1;
  return daysRead > 0 ? { daysRead, days } : null;
}

export function lastDayRead(
  totals: ReadonlyMap<LocalDate, number>,
  today: LocalDate,
): LocalDate | undefined {
  let last: LocalDate | undefined;
  for (const [date, pages] of totals) if (pages > 0 && date <= today && (!last || date > last)) last = date;
  return last;
}

export interface Estimate {
  daysLeft: number;
  date: LocalDate;
}

const ESTIMATE_WINDOW_DAYS = 14;

/** When the book will be finished at the recent pace, or null with no recent pages. */
export function estimateFinish(
  book: Pick<Book, "startPage" | "totalPages" | "startedOn">,
  bookSessions: readonly Session[],
  today: LocalDate,
): Estimate | null {
  const firstEntry = earliestDate(bookSessions);
  if (!firstEntry) return null;
  // Pages before the starting page were never logged, so the days they took don't count either.
  const from = book.startPage > 0 ? firstEntry : (book.startedOn ?? firstEntry);
  const days = Math.min(ESTIMATE_WINDOW_DAYS, Math.max(1, daysBetween(from, today) + 1));
  const pages = pagesInRange(bookSessions, addDays(today, 1 - days), today);
  if (pages === 0) return null;
  const pagesLeft = book.totalPages - book.startPage - sumPages(bookSessions);
  // pagesLeft / (pages / days), with a single division to avoid rounding errors.
  const daysLeft = Math.ceil((pagesLeft * days) / pages);
  return { daysLeft, date: addDays(today, daysLeft) };
}

/** Pages on the dates from `from` to `to`, both included. */
export function pagesInRange(sessions: readonly Session[], from: LocalDate, to: LocalDate): number {
  return sumPages(sessions.filter(({ date }) => date >= from && date <= to));
}

export interface Stats {
  week: number;
  month: number;
  year: number;
  currentStreak: number;
  longestStreak: number;
  finishedThisYear: number;
  averagePerDay: number;
  averageDays: number;
  /** Pages this year, Monday first. */
  byWeekday: number[];
  /** Pages this year, from January to the current month. */
  byMonth: number[];
}

const AVERAGE_WINDOW_DAYS = 30;

export function computeStats(
  books: readonly Book[],
  sessions: readonly Session[],
  today: LocalDate,
): Stats {
  const totals = pagesByDate(sessions);
  const yearStart = startOfYear(today);
  const thisYear = sessions.filter(({ date }) => date >= yearStart && date <= today);

  const byWeekday = Array.from({ length: 7 }, () => 0);
  const byMonth = Array.from({ length: dateParts(today).month }, () => 0);
  for (const { date, pages } of thisYear) {
    const weekday = weekdayIndex(date);
    const month = dateParts(date).month - 1;
    byWeekday[weekday] = (byWeekday[weekday] ?? 0) + pages;
    byMonth[month] = (byMonth[month] ?? 0) + pages;
  }

  const first = earliestDate(sessions);
  const sinceFirst = first ? Math.max(1, daysBetween(first, today) + 1) : AVERAGE_WINDOW_DAYS;
  const averageDays = Math.min(AVERAGE_WINDOW_DAYS, sinceFirst);

  return {
    week: pagesInRange(sessions, startOfWeek(today), today),
    month: pagesInRange(sessions, startOfMonth(today), today),
    year: sumPages(thisYear),
    currentStreak: currentStreak(totals, today),
    longestStreak: longestStreak(totals, today),
    finishedThisYear: books.filter(
      (book) => book.status === "finished" && book.finishedOn && book.finishedOn >= yearStart && book.finishedOn <= today,
    ).length,
    averagePerDay: pagesInRange(sessions, addDays(today, 1 - averageDays), today) / averageDays,
    averageDays,
    byWeekday,
    byMonth,
  };
}

/** Figures over all the reading ever logged. */
export interface Records {
  pages: number;
  daysRead: number;
  /** The day with the most pages, or the first of them. */
  bestDay?: { date: LocalDate; pages: number };
  longestBook?: Book;
  averageRating?: { stars: number; books: number };
}

export function computeRecords(books: readonly Book[], sessions: readonly Session[], today: LocalDate): Records {
  const days = [...pagesByDate(sessions)]
    .map(([date, pages]) => ({ date, pages }))
    .filter(({ date }) => date <= today)
    .sort((a, b) => b.pages - a.pages || a.date.localeCompare(b.date));
  const ratings = books.flatMap(({ rating }) => rating ?? []);
  return {
    pages: days.reduce((sum, { pages }) => sum + pages, 0),
    daysRead: days.length,
    bestDay: days[0],
    longestBook: books
      .filter(({ status }) => status === "finished")
      .reduce<Book | undefined>((best, book) => (best && best.totalPages >= book.totalPages ? best : book), undefined),
    averageRating: ratings.length
      ? { stars: ratings.reduce<number>((sum, rating) => sum + rating, 0) / ratings.length, books: ratings.length }
      : undefined,
  };
}

/**
 * Pages on every day from the first entry to the last, or to `until` if that is later.
 * Days with no reading are included, so that a graph shows the gaps. `total` runs up to that day.
 */
export function pagesPerDay(sessions: readonly Session[], until?: LocalDate): { date: LocalDate; pages: number; total: number }[] {
  const totals = pagesByDate(sessions);
  const dates = [...totals.keys()].sort();
  const first = dates[0];
  let last = dates.at(-1);
  if (!first || !last) return [];
  if (until && until > last) last = until;
  let total = 0;
  return Array.from({ length: daysBetween(first, last) + 1 }, (_, index) => {
    const date = addDays(first, index);
    const pages = totals.get(date) ?? 0;
    total += pages;
    return { date, pages, total };
  });
}
