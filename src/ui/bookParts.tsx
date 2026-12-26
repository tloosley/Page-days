import { colourHex } from "../domain/books";
import { formatDate } from "../domain/dates";
import { currentPage } from "../domain/progress";
import { estimateFinish } from "../domain/reading";
import { count, formatNumber } from "../domain/text";
import type { Book, Session } from "../domain/types";
import { useAppData } from "./AppData";

/** Stands in for a cover: a coloured book with the title's first letter. */
export function Cover({ book, large = false }: { book: Pick<Book, "title" | "colour">; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: colourHex(book.colour) }}
      className={`flex shrink-0 items-center justify-center rounded-r-md rounded-l-sm border-l-4 border-black/25 font-semibold text-white ${
        large ? "h-24 w-16 text-3xl" : "h-14 w-10 text-lg"
      }`}
    >
      {[...book.title.trim()][0]?.toUpperCase()}
    </span>
  );
}

/** A finished book as it looks on a shelf. */
export function Spine({ book, className = "" }: { book: Pick<Book, "colour">; className?: string }) {
  return (
    <span
      className={`h-14 w-4 shrink-0 rounded-sm border-l-4 border-black/25 ${className}`}
      style={{ backgroundColor: colourHex(book.colour) }}
    />
  );
}

export function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const percent = Math.min(100, (value / max) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
      aria-valuetext={`${formatNumber(value)} of ${formatNumber(max)}`}
      className="h-2 overflow-hidden rounded-full bg-accent-soft"
    >
      <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
    </div>
  );
}

export function BookProgress({ book, sessions }: { book: Book; sessions: readonly Session[] }) {
  const page = currentPage(book, sessions);
  // Read before it was added here, so there is no progress to show.
  if (book.status === "finished" && sessions.length === 0) {
    return <p className="text-sm text-muted">{count(book.totalPages, "page")}</p>;
  }
  return (
    <div>
      <Bar value={page} max={book.totalPages} label={`Progress in ${book.title}`} />
      <p className="mt-1.5 text-sm text-muted">
        Page {formatNumber(page)} of {formatNumber(book.totalPages)} ·{" "}
        {Math.floor((page / book.totalPages) * 100)}%
      </p>
    </div>
  );
}

export function EstimatedFinish({ book, sessions }: { book: Book; sessions: readonly Session[] }) {
  const { today } = useAppData();
  if (currentPage(book, sessions) >= book.totalPages) {
    return <p className="text-sm">You’ve reached the last page.</p>;
  }
  const estimate = estimateFinish(book, sessions, today);
  if (!estimate) return <p className="text-sm text-muted">Log some pages to see an estimate</p>;
  return (
    <p className="text-sm">
      Estimated finish: {formatDate(estimate.date)}{" "}
      <span className="text-muted">({count(estimate.daysLeft, "day")} left)</span>
    </p>
  );
}
