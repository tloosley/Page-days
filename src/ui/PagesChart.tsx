import { useLayoutEffect, useRef, useState } from "react";
import { dateParts, formatDate, shortMonthName } from "../domain/dates";
import { pagesPerDay } from "../domain/reading";
import { count, formatNumber, formatPercent } from "../domain/text";
import type { Book, LocalDate, Session } from "../domain/types";
import { Segmented } from "./fields";

const COLUMN = 40;
const TOP = 24;
const PLOT = 96;
const BASE = TOP + PLOT;
const HEIGHT = BASE + 36;

type Unit = "pages" | "percent";

/** One book's reading as a line, a point for each day, scrolling sideways and opening at the latest. */
export function PagesChart({
  book,
  sessions,
  until,
}: {
  book: Book;
  sessions: readonly Session[];
  until?: LocalDate;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [unit, setUnit] = useState<Unit>("pages");
  const days = pagesPerDay(sessions, until);
  const max = Math.max(1, ...days.map((day) => day.pages));
  const read = days.filter((day) => day.pages > 0).length;
  const share = (pages: number) => formatPercent(pages / book.totalPages);
  const describe = (pages: number) =>
    unit === "pages" ? count(pages, "page") : `${share(pages)} of the book`;

  const points = days.map(({ date, pages }, index) => ({
    date,
    pages,
    x: (index + 0.5) * COLUMN,
    y: BASE - (PLOT * pages) / max,
  }));
  const width = days.length * COLUMN;

  useLayoutEffect(() => {
    const element = scroller.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, [days.length]);

  return (
    <div className="card space-y-3">
      <Segmented<Unit>
        legend="Show"
        value={unit}
        onChange={setUnit}
        options={[
          { value: "pages", label: "Pages read" },
          { value: "percent", label: "% of book" },
        ]}
      />
      <p className="text-sm text-muted">
        Read on {formatNumber(read)} of {count(days.length, "day")}. Best day: {describe(max)}.
      </p>
      <div
        ref={scroller}
        role="group"
        aria-label="Graph of reading each day. Scroll sideways to see earlier days."
        tabIndex={0}
        className="relative overflow-x-auto overscroll-x-contain"
      >
        <svg aria-hidden="true" width={width} height={HEIGHT} className="block text-[11px]" textAnchor="middle">
          <line x1={0} x2={width} y1={BASE} y2={BASE} className="stroke-line" />
          <polyline
            points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
            fill="none"
            strokeWidth={2}
            strokeLinejoin="round"
            className="stroke-accent"
          />
          {points.map(({ date, pages, x, y }, index) => {
            const { day, month, year } = dateParts(date);
            return (
              <g key={date}>
                {pages > 0 && (
                  <>
                    <circle cx={x} cy={y} r={4} className="fill-accent" />
                    {/* The outline keeps the line from running through the number. */}
                    <text x={x} y={y - 9} strokeWidth={4} paintOrder="stroke" className="fill-ink stroke-surface">
                      {unit === "pages" ? formatNumber(pages) : share(pages)}
                    </text>
                  </>
                )}
                <text x={x} y={BASE + 15} className="fill-muted">
                  {day}
                </text>
                {(index === 0 || index === days.length - 1 || day === 1) && (
                  <text x={x} y={BASE + 30} className="fill-muted">
                    {month === 1 ? year : shortMonthName(month)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <ul className="sr-only">
          {days
            .filter(({ pages }) => pages > 0)
            .map(({ date, pages }) => (
              <li key={date}>
                {formatDate(date)}: {describe(pages)}
              </li>
            ))}
        </ul>
      </div>
    </div>
  );
}
