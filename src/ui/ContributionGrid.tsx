import { memo, useLayoutEffect, useMemo, useRef, type KeyboardEvent, type MouseEvent } from "react";
import { formatLongDate } from "../domain/dates";
import { goalOn, levelFor, type Level } from "../domain/goals";
import { buildGrid, type MonthLabel } from "../domain/grid";
import { count } from "../domain/text";
import type { Goal, LocalDate } from "../domain/types";

export const SQUARE = 16;
export const GAP = 3;
export const WEEK = SQUARE + GAP;
/** Room inside the scroller for outlines, which would otherwise be clipped. */
export const EDGE = 5;

export const LEVEL_CLASSES: Record<Level, string> = {
  0: "bg-level-0",
  1: "bg-level-1",
  2: "bg-level-2",
  3: "bg-level-3",
  4: "bg-level-4",
};

const ROW_LABELS = ["Mon", "", "Wed", "", "Fri", "", "Sun"];

const ARROWS: Record<string, number> = {
  ArrowUp: -1,
  ArrowDown: 1,
  ArrowLeft: -7,
  ArrowRight: 7,
};

const Square = memo(function Square({
  date,
  pages,
  level,
  isToday,
  selected,
}: {
  date: LocalDate;
  pages: number;
  level: Level;
  isToday: boolean;
  selected: boolean;
}) {
  // Today has an outline inside the square and the selected day one outside it,
  // so the two can be told apart and shown together.
  return (
    <button
      type="button"
      data-date={date}
      data-level={level}
      tabIndex={selected ? 0 : -1}
      aria-pressed={selected}
      aria-current={isToday ? "date" : undefined}
      aria-label={`${formatLongDate(date)}, ${count(pages, "page")}`}
      className={`size-4 rounded-[3px] ${LEVEL_CLASSES[level]} ${
        // Two tones, so that one of them shows on any shade.
        isToday ? "shadow-[inset_0_0_0_2px_var(--ink),inset_0_0_0_3px_var(--paper)]" : ""
      } ${selected ? "ring-2 ring-ink ring-offset-1 ring-offset-paper" : ""} focus-visible:outline-offset-3`}
    />
  );
});

export function ContributionGrid({
  today,
  earliestEntry,
  pagesByDate,
  goals,
  selected,
  onSelect,
}: {
  today: LocalDate;
  earliestEntry: LocalDate | undefined;
  pagesByDate: ReadonlyMap<LocalDate, number>;
  goals: readonly Goal[];
  selected: LocalDate;
  onSelect: (date: LocalDate) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  const { days, labels } = useMemo(() => buildGrid(today, earliestEntry), [today, earliestEntry]);
  const selectedIndex = days.indexOf(selected);

  // Open at the newest week, then keep the selected day in view as it moves.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    if (!opened.current) {
      opened.current = true;
      element.scrollLeft = element.scrollWidth;
      return;
    }
    const left = Math.floor(selectedIndex / 7) * WEEK;
    const right = left + SQUARE + 2 * EDGE;
    if (left < element.scrollLeft) element.scrollLeft = left - WEEK;
    else if (right > element.scrollLeft + element.clientWidth) {
      element.scrollLeft = right - element.clientWidth + WEEK;
    }
  }, [selectedIndex, days]);

  function select(date: LocalDate | undefined) {
    if (!date) return;
    onSelect(date);
    scroller.current
      ?.querySelector<HTMLElement>(`[data-date="${date}"]`)
      ?.focus({ preventScroll: true });
  }

  function handleKey(event: KeyboardEvent) {
    const step = ARROWS[event.key];
    if (step === undefined && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    if (event.key === "Home") select(days[0]);
    else if (event.key === "End") select(days.at(-1));
    else select(days[selectedIndex + (step ?? 0)]);
  }

  function handleClick(event: MouseEvent) {
    const square = (event.target as HTMLElement).closest<HTMLElement>("[data-date]");
    select(square?.dataset.date);
  }

  return (
    <div>
      <div className="flex">
        <WeekdayLabels />
        <div ref={scroller} className="relative min-w-0 flex-1 overflow-x-auto overscroll-x-contain">
          <div className="relative w-max" style={{ padding: EDGE, paddingTop: 0 }}>
            <MonthLabels labels={labels} />
            <div
              role="group"
              aria-label="Pages read each day. Use the arrow keys to move between days."
              className="grid grid-flow-col"
              style={{ gridTemplateRows: `repeat(7, ${SQUARE}px)`, gap: GAP, paddingTop: EDGE }}
              onKeyDown={handleKey}
              onClick={handleClick}
            >
              {days.map((date) => {
                const pages = pagesByDate.get(date) ?? 0;
                return (
                  <Square
                    key={date}
                    date={date}
                    pages={pages}
                    level={levelFor(pages, goalOn(goals, date))}
                    isToday={date === today}
                    selected={date === selected}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <GridLegend />
    </div>
  );
}

export function WeekdayLabels() {
  return (
    <div aria-hidden="true" className="w-7 shrink-0 text-[11px] leading-4 text-muted" style={{ paddingTop: 18 + EDGE }}>
      {ROW_LABELS.map((label, index) => (
        <div key={index} style={{ height: SQUARE, marginBottom: GAP }}>
          {label}
        </div>
      ))}
    </div>
  );
}

export function MonthLabels({ labels, strongWeek }: { labels: readonly MonthLabel[]; strongWeek?: number }) {
  return (
    <div aria-hidden="true" className="h-[18px] text-[11px] leading-4 text-muted">
      {labels.map(({ week, text }) => (
        <span
          key={week}
          className={`absolute top-0 whitespace-nowrap ${week === strongWeek ? "font-semibold text-ink" : ""}`}
          style={{ left: EDGE + week * WEEK }}
        >
          {text}
        </span>
      ))}
    </div>
  );
}

export function GridLegend() {
  return (
    <div
      role="img"
      aria-label="Shading runs from no pages, through part of the daily goal, to twice the goal or more."
      className="mt-1 flex items-center justify-end gap-[3px] text-xs text-muted"
    >
      <span className="mr-1">Less</span>
      {Object.values(LEVEL_CLASSES).map((level) => (
        <span key={level} className={`size-3 rounded-[3px] ${level}`} />
      ))}
      <span className="ml-1">More</span>
    </div>
  );
}
