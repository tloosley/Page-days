import { Link } from "react-router";
import { formatRecentDate } from "../domain/dates";
import { currentPage, latestSession } from "../domain/progress";
import type { Book } from "../domain/types";
import { useAppData } from "./AppData";
import { BookProgress, Cover, EstimatedFinish } from "./bookParts";
import { useSheets } from "./sheetContext";

const MOST_SHOWN = 3;

/** The books being read, most recently read first. With several, each has its own Log button. */
export function ReadingBooks({ books }: { books: readonly Book[] }) {
  const several = books.length > 1;
  return (
    <section aria-labelledby="reading-now">
      <h2 id="reading-now" className={several ? "mb-2 font-semibold" : "sr-only"}>
        Reading now
      </h2>
      <ul className="space-y-3">
        {books.slice(0, MOST_SHOWN).map((book) => (
          <BookCard key={book.id} book={book} withLog={several} />
        ))}
      </ul>
      {books.length > MOST_SHOWN && (
        <Link to="/library" className="btn btn-quiet mt-1 w-full">
          See all {books.length} in your library
        </Link>
      )}
    </section>
  );
}

function BookCard({ book, withLog }: { book: Book; withLog: boolean }) {
  const { sessionsByBook, today } = useAppData();
  const { open } = useSheets();
  const sessions = sessionsByBook.get(book.id) ?? [];
  const latest = latestSession(sessions);
  const atEnd = currentPage(book, sessions) >= book.totalPages;

  return (
    <li className="card flex gap-3">
      <Cover book={book} />
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <Link
            to={`/books/${book.id}`}
            className="-my-2.5 inline-flex min-h-11 min-w-11 items-center font-semibold underline-offset-4 hover:underline"
          >
            {book.title}
          </Link>
          {book.author && <p className="text-sm text-muted">{book.author}</p>}
        </div>
        <BookProgress book={book} sessions={sessions} />
        <EstimatedFinish book={book} sessions={sessions} />
        {latest && (
          <p className="line-clamp-3 text-sm">
            <span className="text-muted">
              Last read {formatRecentDate(latest.date, today)}
              {latest.note && ": "}
            </span>
            {latest.note}
          </p>
        )}
        {atEnd ? (
          <button
            type="button"
            className="btn btn-secondary w-full"
            onClick={() => open({ kind: "finish", book })}
          >
            Mark as finished
          </button>
        ) : (
          withLog && (
            <button
              type="button"
              className="btn btn-secondary w-full"
              aria-label={`Log ${book.title}`}
              onClick={() => open({ kind: "log", bookId: book.id })}
            >
              Log
            </button>
          )
        )}
      </div>
    </li>
  );
}
