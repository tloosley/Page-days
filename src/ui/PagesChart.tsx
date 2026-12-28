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

/**
 * One book's reading as a line, scrolling sideways and opening at the latest day. It shows either
 * the pages read each day, or how far through the book each day ended, which stays level on days off.
 */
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
  const isPercent = unit === "percent";
  const height = (share: number) => BASE - PLOT * share;

  const progressAfter = (total: number) => (book.startPage + total) / book.totalPages;
  const points = days.map(({ date, pages, total }, index) => {
    const progress = progressAfter(total);
    return {
      date,
      pages,
      x: (index + 0.5) * COLUMN,
      y: height(isPercent ? progress : pages / max),
      label: isPercent ? formatPercent(progress) : formatNumber(pages),
      spoken: isPercent ? `${formatPercent(progress)} of the book` : count(pages, "page"),
    };
  });
  // Progress starts from where the book was picked up, so that the first day shows as a climb.
  const line = points.map(({ x, y }) => `${x},${y}`);
  if (isPercent) line.unshift(`0,${height(progressAfter(0))}`);
  const scale = isPercent
    ? [0, 0.5, 1].map((share) => ({ share, text: `${share * 100}%` }))
    : [0, 1].map((share) => ({ share, text: formatNumber(share * max) }));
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
        Read on {formatNumber(read)} of {count(days.length, "day")}.{" "}
        {isPercent
          ? `${formatPercent(progressAfter(days.at(-1)?.total ?? 0))} of the book so far.`
          : `Best day: ${count(max, "page")}.`}
      </p>
      <div className="flex">
        <svg aria-hidden="true" width={36} height={HEIGHT} className="shrink-0 text-[11px]" textAnchor="end">
          {scale.map(({ share, text }) => (
            <text key={share} x={32} y={height(share) + 4} className="fill-muted">
              {text}
            </text>
          ))}
        </svg>
        <div
          ref={scroller}
          role="group"
          aria-label="Graph of reading each day. Scroll sideways to see earlier days."
          tabIndex={0}
          className="relative min-w-0 flex-1 overflow-x-auto overscroll-x-contain"
        >
          <svg aria-hidden="true" width={width} height={HEIGHT} className="block text-[11px]" textAnchor="middle">
            {scale.map(({ share }) => (
              <line key={share} x1={0} x2={width} y1={height(share)} y2={height(share)} className="stroke-line" />
            ))}
            <polyline
              points={line.join(" ")}
              fill="none"
              strokeWidth={2}
              strokeLinejoin="round"
              className="stroke-accent"
            />
            {points.map(({ date, pages, x, y, label }, index) => {
              const { day, month, year } = dateParts(date);
              return (
                <g key={date}>
                  {pages > 0 && (
                    <>
                      <circle cx={x} cy={y} r={4} className="fill-accent" />
                      {/* The outline keeps the line from running through the number. */}
                      <text x={x} y={y - 9} strokeWidth={4} paintOrder="stroke" className="fill-ink stroke-surface">
                        {label}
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
            {points
              .filter(({ pages }) => pages > 0)
              .map(({ date, spoken }) => (
                <li key={date}>
                  {formatDate(date)}: {spoken}
                </li>
              ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
