import { useId, useLayoutEffect, useMemo, useRef } from "react";
import { formatLongDate } from "../domain/dates";
import { goalOn, levelFor } from "../domain/goals";
import { count } from "../domain/text";
import type { Goal, LocalDate } from "../domain/types";
import { buildYearGrid, type PeriodSummary } from "../domain/year";
import { EDGE, GAP, GridLegend, LEVEL_CLASSES, MonthLabels, SQUARE, WEEK, WeekdayLabels } from "./ContributionGrid";

/** One calendar year of the grid on Today. It is only for looking at, so it is a single picture. */
export function YearGrid({
  year,
  month,
  today,
  summary,
  pagesByDate,
  goals,
}: {
  year: number;
  /** The month to bring into view, from 1 to 12. */
  month: number | null;
  today: LocalDate;
  summary: PeriodSummary;
  pagesByDate: ReadonlyMap<LocalDate, number>;
  goals: readonly Goal[];
}) {
  const id = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const { days, offset, labels } = useMemo(() => buildYearGrid(year, today), [year, today]);
  const monthWeek = month ? labels[month - 1]?.week : undefined;
  const isUnfinished = days.at(-1) === today;

  // Without a month, the current year opens at the newest week and a past one at January.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    if (monthWeek !== undefined) element.scrollLeft = monthWeek * WEEK + GAP;
    else element.scrollLeft = isUnfinished ? element.scrollWidth : 0;
  }, [monthWeek, isUnfinished]);

  const { busiest, daysRead } = summary;
  const description = busiest
    ? `You read on ${daysRead} of ${count(days.length, "day")}. The most in one day was ${count(busiest.pages, "page")}, on ${formatLongDate(busiest.date)}.`
    : "No pages logged.";

  return (
    <section>
      <h2 id={id} className="mb-3 font-semibold">
        Pages by day, {year}
      </h2>
      <div className="flex">
        <WeekdayLabels />
        <div
          ref={scroller}
          role="region"
          aria-labelledby={id}
          tabIndex={0}
          className="relative min-w-0 flex-1 overflow-x-auto overscroll-x-contain"
        >
          <div className="relative w-max" style={{ padding: EDGE, paddingTop: 0 }}>
            <MonthLabels labels={labels} strongWeek={monthWeek} />
            <div
              role="img"
              aria-label={description}
              className="grid grid-flow-col"
              style={{ gridTemplateRows: `repeat(7, ${SQUARE}px)`, gap: GAP, paddingTop: EDGE }}
            >
              {days.map((date, index) => {
                const level = levelFor(pagesByDate.get(date) ?? 0, goalOn(goals, date));
                return (
                  <span
                    key={date}
                    data-date={date}
                    data-level={level}
                    className={`size-4 rounded-[3px] ${LEVEL_CLASSES[level]}`}
                    style={index === 0 ? { gridRowStart: offset + 1 } : undefined}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <GridLegend />
    </section>
  );
}
