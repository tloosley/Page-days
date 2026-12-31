import type { Book, LocalDate, Session } from "./types";
import {
  addDays,
  dateParts,
  daysBetween,
  shortMonthName,
  startOfMonth,
  startOfWeek,
  weekdayIndex,
} from "./dates";
import type { MonthLabel } from "./grid";
import { sumPages } from "./progress";
import { longestStreak, pagesByDate } from "./reading";

export interface YearRange {
  first: number;
  last: number;
}

/** From the earliest year with an entry or a finished book to the current year. */
export function yearRange(
  books: readonly Book[],
  sessions: readonly Session[],
  today: LocalDate,
): YearRange {
  let earliest = today;
  for (const { date } of sessions) if (date < earliest) earliest = date;
  for (const { status, finishedOn } of books) {
    if (status === "finished" && finishedOn && finishedOn < earliest) earliest = finishedOn;
  }
  return { first: dateParts(earliest).year, last: dateParts(today).year };
}

/** Reads a year from an address, or null when it is malformed or out of range. */
export function parseYear(text: string | undefined, { first, last }: YearRange): number | null {
  if (!text || !/^\d{4}$/.test(text)) return null;
  const year = Number(text);
  return year >= first && year <= last ? year : null;
}

/** The last month of a year to show: December, or this month in the current year. */
export function lastMonth(year: number, today: LocalDate): number {
  const now = dateParts(today);
  return year === now.year ? now.month : 12;
}

/** Dates from `from` to `to`, both included. */
export interface Period {
  from: LocalDate;
  to: LocalDate;
}

/** A whole year, or one month of it from 1 to 12, going no further than today. */
export function periodOf(year: number, month: number | null, today: LocalDate): Period {
  const from = `${year}-${String(month ?? 1).padStart(2, "0")}-01`;
  const end = month ? addDays(startOfMonth(addDays(from, 31)), -1) : `${year}-12-31`;
  return { from, to: end < today ? end : today };
}

export interface PeriodSummary {
  pages: number;
  daysRead: number;
  /** Counts only days in the period, so a streak that runs over its edge is cut there. */
  longestStreak: number;
  /** The day with the most pages, or the first of them. */
  busiest: { date: LocalDate; pages: number } | null;
  /** In the order they were finished. */
  finished: Book[];
  /** Some of the finished books have no entries, so their pages are in no total. */
  hasUnlogged: boolean;
}

export function summarise(
  books: readonly Book[],
  sessions: readonly Session[],
  { from, to }: Period,
): PeriodSummary {
  const inPeriod = sessions.filter(({ date }) => date >= from && date <= to);
  const totals = pagesByDate(inPeriod);

  let daysRead = 0;
  let busiest: PeriodSummary["busiest"] = null;
  for (const [date, pages] of totals) {
    if (pages <= 0) continue;
    daysRead += 1;
    if (!busiest || pages > busiest.pages || (pages === busiest.pages && date < busiest.date)) {
      busiest = { date, pages };
    }
  }

  const finished = books
    .filter(
      ({ status, finishedOn }) =>
        status === "finished" && finishedOn && finishedOn >= from && finishedOn <= to,
    )
    .sort(
      (a, b) =>
        (a.finishedOn ?? "").localeCompare(b.finishedOn ?? "") || a.createdAt.localeCompare(b.createdAt),
    );
  const logged = new Set(sessions.map(({ bookId }) => bookId));

  return {
    pages: sumPages(inPeriod),
    daysRead,
    longestStreak: longestStreak(totals, to),
    busiest,
    finished,
    hasUnlogged: finished.some(({ id }) => !logged.has(id)),
  };
}

/** Pages in each month, January first: all 12, or up to this month in the current year. */
export function pagesByMonth(sessions: readonly Session[], year: number, today: LocalDate): number[] {
  const months = Array.from({ length: lastMonth(year, today) }, () => 0);
  const { from, to } = periodOf(year, null, today);
  for (const { date, pages } of sessions) {
    if (date < from || date > to) continue;
    const month = dateParts(date).month - 1;
    months[month] = (months[month] ?? 0) + pages;
  }
  return months;
}

export interface YearGrid {
  /** Every day from 1 January to 31 December, or to today. */
  days: LocalDate[];
  /** Rows to leave empty above 1 January, so that Monday is always the top row. */
  offset: number;
  /** One for each month, January first. */
  labels: MonthLabel[];
}

export function buildYearGrid(year: number, today: LocalDate): YearGrid {
  const { from, to } = periodOf(year, null, today);
  return {
    days: Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => addDays(from, index)),
    offset: weekdayIndex(from),
    labels: Array.from({ length: lastMonth(year, today) }, (_, index) => ({
      week: Math.floor(daysBetween(startOfWeek(from), periodOf(year, index + 1, today).from) / 7),
      text: shortMonthName(index + 1),
    })),
  };
}

/** One year's figures beside another's, up to the same day of the year when one is unfinished. */
export interface YearFigures {
  year: number;
  summary: PeriodSummary;
  months: number[];
  /** Pages up to today's day and month, when either year is the current one. */
  pagesByNow: number | null;
}

export function compareYears(
  books: readonly Book[],
  sessions: readonly Session[],
  years: readonly [number, number],
  today: LocalDate,
): [YearFigures, YearFigures] {
  const isPartial = years.includes(dateParts(today).year) && !today.endsWith("-12-31");
  const figures = (year: number): YearFigures => {
    const to = `${year}${today.slice(4)}`;
    const soFar = sessions.filter(({ date }) => date >= `${year}-01-01` && date <= to);
    return {
      year,
      summary: summarise(books, sessions, periodOf(year, null, today)),
      months: pagesByMonth(sessions, year, today),
      pagesByNow: isPartial ? sumPages(soFar) : null,
    };
  };
  return [figures(years[0]), figures(years[1])];
}
