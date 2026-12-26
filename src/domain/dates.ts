import type { LocalDate } from "./types";

const MONTHS = [
  "January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December",
] as const;

export const WEEKDAYS = [
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
] as const;

const DAY_MS = 86_400_000;

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

function format(year: number, month: number, day: number): LocalDate {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

export function dateParts(date: LocalDate): { year: number; month: number; day: number } {
  const [year = NaN, month = NaN, day = NaN] = date.split("-").map(Number);
  return { year, month, day };
}

/**
 * Calendar arithmetic runs on UTC midnights. UTC has no clock changes, so every
 * calendar day is exactly one step and none is skipped or repeated.
 */
function toUtc(date: LocalDate): Date {
  const { year, month, day } = dateParts(date);
  return new Date(Date.UTC(year, month - 1, day));
}

function fromUtc(date: Date): LocalDate {
  return format(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** The calendar date that the device's clock shows at this instant. */
export function toLocalDate(instant: Date): LocalDate {
  return format(instant.getFullYear(), instant.getMonth() + 1, instant.getDate());
}

/** Before 4 am, reading often belongs to the evening before. */
export function isSmallHours(instant: Date): boolean {
  return instant.getHours() < 4;
}

export function isLocalDate(value: unknown): value is LocalDate {
  return (
    typeof value === "string" &&
    /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(toUtc(value).getTime()) &&
    fromUtc(toUtc(value)) === value
  );
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const { year, month, day } = dateParts(date);
  return fromUtc(new Date(Date.UTC(year, month - 1, day + days)));
}

/** Calendar days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / DAY_MS);
}

/** 0 for Monday to 6 for Sunday. */
export function weekdayIndex(date: LocalDate): number {
  return (toUtc(date).getUTCDay() + 6) % 7;
}

export function startOfWeek(date: LocalDate): LocalDate {
  return addDays(date, -weekdayIndex(date));
}

export function startOfMonth(date: LocalDate): LocalDate {
  return `${date.slice(0, 7)}-01`;
}

export function startOfYear(date: LocalDate): LocalDate {
  return `${date.slice(0, 4)}-01-01`;
}

export function monthName(month: number): string {
  return MONTHS[month - 1] ?? "";
}

export function shortMonthName(month: number): string {
  return monthName(month).slice(0, 3);
}

/** "25 Dec 2026" */
export function formatDate(date: LocalDate): string {
  const { year, month, day } = dateParts(date);
  return `${day} ${shortMonthName(month)} ${year}`;
}

/** "today", "yesterday", "Sunday" within the last week, or "25 Dec 2026" */
export function formatRecentDate(date: LocalDate, today: LocalDate): string {
  const ago = daysBetween(date, today);
  if (ago === 0) return "today";
  if (ago === 1) return "yesterday";
  if (ago > 1 && ago < 7) return WEEKDAYS[weekdayIndex(date)] ?? "";
  return formatDate(date);
}

/** "25 December 2026" */
export function formatLongDate(date: LocalDate): string {
  const { year, month, day } = dateParts(date);
  return `${day} ${monthName(month)} ${year}`;
}
