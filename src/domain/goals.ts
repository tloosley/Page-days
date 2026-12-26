import { DEFAULT_PAGES_PER_DAY, type BookGoal, type Goal, type LocalDate } from "./types";
import { addDays } from "./dates";

export type Level = 0 | 1 | 2 | 3 | 4;

/** The daily goal in force on a date. Days before the first goal use the first goal. */
export function goalOn(goals: readonly Goal[], date: LocalDate): number {
  let first: Goal | undefined;
  let inForce: Goal | undefined;
  for (const goal of goals) {
    if (!first || goal.effectiveFrom < first.effectiveFrom) first = goal;
    if (goal.effectiveFrom <= date && (!inForce || goal.effectiveFrom > inForce.effectiveFrom)) {
      inForce = goal;
    }
  }
  return (inForce ?? first)?.pagesPerDay ?? DEFAULT_PAGES_PER_DAY;
}

export function levelFor(pages: number, goal: number): Level {
  if (pages <= 0) return 0;
  if (pages * 2 < goal) return 1;
  if (pages < goal) return 2;
  if (pages < goal * 2) return 3;
  return 4;
}

/**
 * The goal records to save so that `pagesPerDay` applies from today.
 *
 * If the only goal so far also began today, replacing it would make the new goal
 * the "first goal" and recolour earlier days. In that case the old goal is
 * re-anchored to the earliest entry, so those days keep their level.
 */
export function planGoalChange(
  goals: readonly Goal[],
  pagesPerDay: number,
  today: LocalDate,
  earliestEntry: LocalDate | undefined,
): Goal[] {
  const next: Goal = { effectiveFrom: today, pagesPerDay };
  const hasEarlierGoal = goals.some((goal) => goal.effectiveFrom < today);
  if (hasEarlierGoal || !earliestEntry || earliestEntry >= today) return [next];
  const previous = goalOn(goals, addDays(today, -1));
  return [{ effectiveFrom: earliestEntry, pagesPerDay: previous }, next];
}

/** The number of books to finish in a year, if there was a goal. */
export function bookGoalFor(goals: readonly BookGoal[] | undefined, year: number): number | undefined {
  let inForce: BookGoal | undefined;
  for (const goal of goals ?? []) {
    if (goal.fromYear <= year && (!inForce || goal.fromYear > inForce.fromYear)) inForce = goal;
  }
  return inForce?.books ?? undefined;
}

/** The goals to save so that `books` applies from this year, leaving earlier years as they were. */
export function planBookGoalChange(
  goals: readonly BookGoal[] | undefined,
  books: number | undefined,
  year: number,
): BookGoal[] | undefined {
  const next = (goals ?? []).filter((goal) => goal.fromYear < year);
  if (bookGoalFor(next, year) !== books) next.push({ fromYear: year, books: books ?? null });
  return next.length > 0 ? next : undefined;
}

/** Earlier versions kept one goal without its year. The first of them came out in 2026. */
export function fromUndatedBookGoal(books: number | undefined): BookGoal[] | undefined {
  return books === undefined ? undefined : [{ fromYear: 2026, books }];
}
