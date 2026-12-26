import { useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { colourHex } from "../domain/books";
import { formatDate, monthName } from "../domain/dates";
import { count, formatNumber } from "../domain/text";
import type { Book } from "../domain/types";
import { lastMonth, pagesByMonth, parseYear, periodOf, summarise, yearRange, type YearRange } from "../domain/year";
import { useAppData } from "../ui/AppData";
import { BarChart } from "../ui/BarChart";
import { Field } from "../ui/fields";
import { BackIcon, ForwardIcon } from "../ui/icons";
import { Page } from "../ui/Page";
import { YearGrid } from "../ui/YearGrid";
import { Stat } from "./Stats";

export function YearScreen() {
  const { books, sessions, today } = useAppData();
  const range = yearRange(books, sessions, today);
  const year = parseYear(useParams().year, range);
  if (year === null) return <Navigate to="/stats" replace />;
  // Each year starts afresh, with its heading focused and no month chosen.
  return <YearDetails key={year} year={year} range={range} />;
}

function YearDetails({ year, range }: { year: number; range: YearRange }) {
  const { books, sessions, goals, settings, today, pagesByDate } = useAppData();
  const [month, setMonth] = useState<number | null>(null);
  const wholeYear = summarise(books, sessions, periodOf(year, null, today));
  const shown = month ? summarise(books, sessions, periodOf(year, month, today)) : wholeYear;
  const isCurrent = year === range.last;
  const isEmpty = wholeYear.pages === 0 && wholeYear.finished.length === 0;
  const goal = isCurrent && !month ? settings.yearlyBookGoal : undefined;

  return (
    <Page title={String(year)} back={{ to: "/stats", label: "Back to stats" }}>
      <div className="space-y-6">
        {range.first < range.last && (
          <nav aria-label="Years" className="flex justify-between">
            {year > range.first && (
              <Link
                to={`/year/${year - 1}`}
                aria-label={`Previous year, ${year - 1}`}
                className="btn btn-secondary pl-2"
              >
                <BackIcon className="size-5" />
                {year - 1}
              </Link>
            )}
            {year < range.last && (
              <Link
                to={`/year/${year + 1}`}
                aria-label={`Next year, ${year + 1}`}
                className="btn btn-secondary ml-auto pr-2"
              >
                {year + 1}
                <ForwardIcon className="size-5" />
              </Link>
            )}
          </nav>
        )}

        {isEmpty ? (
          <p className="text-muted">
            {isCurrent
              ? `Nothing logged in ${year} yet. The pages you read and the books you finish will appear here.`
              : `Nothing logged in ${year}.`}
          </p>
        ) : (
          <>
            <Field label="Show">
              {(props) => (
                <select
                  {...props}
                  className="field"
                  value={month ?? ""}
                  onChange={(event) => setMonth(Number(event.target.value) || null)}
                >
                  <option value="">Whole year</option>
                  {Array.from({ length: lastMonth(year, today) }, (_, index) => (
                    <option key={index} value={index + 1}>
                      {monthName(index + 1)}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <div>
              <dl className="grid grid-cols-2 gap-3">
                <Stat
                  label="Pages read"
                  value={formatNumber(shown.pages)}
                  unit={shown.pages === 1 ? "page" : "pages"}
                />
                <Stat
                  label="Days read"
                  value={formatNumber(shown.daysRead)}
                  unit={shown.daysRead === 1 ? "day" : "days"}
                />
                <Stat
                  label="Books finished"
                  value={formatNumber(shown.finished.length)}
                  unit={goal ? `of ${count(goal, "book")}` : shown.finished.length === 1 ? "book" : "books"}
                />
                <Stat
                  label="Longest streak"
                  value={formatNumber(shown.longestStreak)}
                  unit={shown.longestStreak === 1 ? "day" : "days"}
                />
              </dl>
              {shown.hasUnlogged && (
                <p className="mt-2 text-sm text-muted">Page totals count only the reading you logged.</p>
              )}
            </div>

            {/* Books can be added as already finished, so a year may have books but no pages. */}
            {wholeYear.pages > 0 && (
              <YearGrid
                year={year}
                month={month}
                today={today}
                summary={wholeYear}
                pagesByDate={pagesByDate}
                goals={goals}
              />
            )}

            {wholeYear.pages > 0 && !month && (
              <BarChart
                title={`Pages by month, ${year}`}
                bars={pagesByMonth(sessions, year, today).map((value, index) => ({
                  label: monthName(index + 1),
                  value,
                }))}
              />
            )}

            <FinishedBooks
              period={month ? `${monthName(month)} ${year}` : String(year)}
              books={shown.finished}
            />
          </>
        )}
      </div>
    </Page>
  );
}

function FinishedBooks({ period, books }: { period: string; books: readonly Book[] }) {
  return (
    <section aria-labelledby="finished-books">
      <h2 id="finished-books" className="mb-2 font-semibold">
        Finished in {period}
      </h2>
      {books.length === 0 ? (
        <p className="text-muted">No books finished in {period}.</p>
      ) : (
        <>
          <div aria-hidden="true" className="mb-3 flex flex-wrap gap-1">
            {books.map((book) => (
              <span
                key={book.id}
                className="h-14 w-4 rounded-sm border-l-4 border-black/25"
                style={{ backgroundColor: colourHex(book.colour) }}
              />
            ))}
          </div>
          <ol className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {books.map((book) => (
              <FinishedRow key={book.id} book={book} />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

/** The link covers the whole row but is named by the title alone, as notes can be long. */
function FinishedRow({ book }: { book: Book }) {
  return (
    <li className="relative p-3 hover:bg-sunken">
      <Link
        to={`/books/${book.id}`}
        className="block font-medium outline-none after:absolute after:inset-0 after:-outline-offset-2 after:outline-accent focus-visible:after:outline-2"
      >
        {book.title}
      </Link>
      {book.author && <p className="text-sm text-muted">{book.author}</p>}
      <p className="text-sm text-muted">
        {book.finishedOn && `Finished ${formatDate(book.finishedOn)}`}
        {book.rating && ` · ${book.rating} out of 5`}
      </p>
      {book.notes && <p className="mt-1 line-clamp-2 text-sm">{book.notes}</p>}
    </li>
  );
}
