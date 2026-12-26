import { DEFAULT_PAGES_PER_DAY, type Goal, type LocalDate } from "./types";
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
