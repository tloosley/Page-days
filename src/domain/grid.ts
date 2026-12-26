import type { LocalDate } from "./types";
import { addDays, dateParts, daysBetween, shortMonthName, startOfWeek } from "./dates";

const MIN_WEEKS = 53;

export interface MonthLabel {
  /** Index of the week column that the label sits above. */
  week: number;
  text: string;
}

export interface GridRange {
  /** Every day from a Monday up to and including today. */
  days: LocalDate[];
  labels: MonthLabel[];
}

/** The first day drawn: 53 weeks back, or the week of the earliest entry if that is further. */
export function gridStart(today: LocalDate, earliestEntry: LocalDate | undefined): LocalDate {
  const defaultStart = addDays(startOfWeek(today), -7 * (MIN_WEEKS - 1));
  return earliestEntry && earliestEntry < defaultStart ? startOfWeek(earliestEntry) : defaultStart;
}

export function buildGrid(today: LocalDate, earliestEntry: LocalDate | undefined): GridRange {
  const start = gridStart(today, earliestEntry);
  const days = Array.from({ length: daysBetween(start, today) + 1 }, (_, index) => addDays(start, index));

  const labels: MonthLabel[] = [];
  days.forEach((date, index) => {
    const { year, month, day } = dateParts(date);
    if (day === 1 || index === 0) {
      labels.push({
        week: Math.floor(index / 7),
        text: month === 1 ? `${shortMonthName(month)} ${year}` : shortMonthName(month),
      });
    }
  });
  // The first column usually starts mid-month; drop its label if the next would collide.
  const [first, second] = labels;
  if (first && second && second.week - first.week < 2) labels.shift();
  return { days, labels };
}
