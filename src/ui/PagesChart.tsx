import { useLayoutEffect, useRef } from "react";
import { dateParts, formatDate, shortMonthName } from "../domain/dates";
import { pagesPerDay } from "../domain/reading";
import { count, formatNumber } from "../domain/text";
import type { LocalDate, Session } from "../domain/types";

const BAR_HEIGHT = 96;

/** One book's pages, a column for each day, scrolling sideways and opening at the latest. */
export function PagesChart({ sessions, until }: { sessions: readonly Session[]; until?: LocalDate }) {
  const scroller = useRef<HTMLDivElement>(null);
  const days = pagesPerDay(sessions, until);
  const max = Math.max(1, ...days.map((day) => day.pages));
  const read = days.filter((day) => day.pages > 0).length;

  useLayoutEffect(() => {
    const element = scroller.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, [days.length]);

  return (
    <div className="card space-y-2">
      <p className="text-sm text-muted">
        Read on {formatNumber(read)} of {count(days.length, "day")}. Best day: {count(max, "page")}.
      </p>
      <div
        ref={scroller}
        role="group"
        aria-label="Graph of pages read each day. Scroll sideways to see earlier days."
        tabIndex={0}
        className="relative overflow-x-auto overscroll-x-contain"
      >
        <ul className="flex w-max">
          {days.map(({ date, pages }, index) => {
            const { day, month, year } = dateParts(date);
            return (
              <li key={date} aria-hidden={pages === 0 || undefined} className="w-8 shrink-0 text-center">
                <span aria-hidden="true" className="flex flex-col items-center justify-end border-b border-line" style={{ height: BAR_HEIGHT + 20 }}>
                  {pages > 0 && (
                    <>
                      <span className="text-xs tabular-nums">{formatNumber(pages)}</span>
                      <span
                        className="w-5 rounded-t bg-accent"
                        style={{ height: Math.max(2, (BAR_HEIGHT * pages) / max) }}
                      />
                    </>
                  )}
                </span>
                <span aria-hidden="true" className="block h-8 text-[11px] leading-4 text-muted">
                  <span className="block">{day}</span>
                  {(index === 0 || index === days.length - 1 || day === 1) && (
                    <span className="block">{month === 1 ? year : shortMonthName(month)}</span>
                  )}
                </span>
                {pages > 0 && (
                  <span className="sr-only">
                    {formatDate(date)}: {count(pages, "page")}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
