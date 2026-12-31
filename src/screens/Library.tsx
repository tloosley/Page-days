import { useState } from "react";
import { Link } from "react-router";
import {
  BOOK_FILTERS,
  BOOK_SORTS,
  describeRating,
  groupByStatus,
  matchesFilter,
  matchesSearch,
  STATUS_LABELS,
  type BookFilter,
  type BookSort,
} from "../domain/books";
import { formatDate } from "../domain/dates";
import { currentPage } from "../domain/progress";
import { count, formatNumber } from "../domain/text";
import type { Book } from "../domain/types";
import { useAppData } from "../ui/AppData";
import { Cover } from "../ui/bookParts";
import { Bookshelf } from "../ui/Bookshelf";
import { readDeviceState, writeDeviceState, type DeviceKey } from "../ui/deviceState";
import { Field, TextInput } from "../ui/fields";
import { PlusIcon } from "../ui/icons";
import { Page } from "../ui/Page";
import { useSheets } from "../ui/sheetContext";

/** A choice kept on this device, so that it is still there after opening a book. */
function useDeviceChoice<T extends string>(key: DeviceKey, options: Record<T, unknown>, initial: T) {
  const [value, setValue] = useState<T>(() => {
    const saved = readDeviceState(key);
    return saved !== null && Object.hasOwn(options, saved) ? (saved as T) : initial;
  });
  function choose(next: T) {
    setValue(next);
    writeDeviceState(key, next);
  }
  return [value, choose] as const;
}

export function LibraryScreen() {
  const { books, sessionsByBook, settings, words } = useAppData();
  const { open } = useSheets();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useDeviceChoice<BookSort>("library-sort", BOOK_SORTS, "recent");
  const [show, setShow] = useDeviceChoice<BookFilter>("library-show", BOOK_FILTERS, "all");
  const found = books.filter((book) => matchesSearch(book, query) && matchesFilter(book, show));
  const isNarrowed = query.trim() !== "" || show !== "all";

  return (
    <Page title="Library">
      <div className="space-y-6">
        <button
          type="button"
          className="btn btn-primary w-full"
          onClick={() => open({ kind: "add-book" })}
        >
          <PlusIcon className="size-5" />
          Add a book
        </button>

        {settings.showPassages && (
          <Link to="/passages" className="btn btn-secondary w-full">
            Search quotes and thoughts
          </Link>
        )}

        {words.length > 0 && (
          <Link to="/words" className="btn btn-secondary w-full">
            New words
          </Link>
        )}

        {books.length === 0 ? (
          <p className="text-muted">Your books will appear here, grouped by status.</p>
        ) : (
          <>
            <Field label="Search by title or author">
              {(props) => <TextInput {...props} type="search" value={query} onChange={setQuery} />}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Sort by">
                {(props) => (
                  <select
                    {...props}
                    className="field"
                    value={sort}
                    onChange={(event) => setSort(event.target.value as BookSort)}
                  >
                    {Object.entries(BOOK_SORTS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Show">
                {(props) => (
                  <select
                    {...props}
                    className="field"
                    value={show}
                    onChange={(event) => setShow(event.target.value as BookFilter)}
                  >
                    {Object.entries(BOOK_FILTERS).map(([key, { label }]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </div>
            <p role="status" className={isNarrowed ? "text-muted" : "sr-only"}>
              {isNarrowed &&
                (found.length === 0
                  ? query.trim()
                    ? "No books match your search."
                    : "No books have that rating yet."
                  : `Showing ${formatNumber(found.length)} of ${count(books.length, "book")}.`)}
            </p>
            {groupByStatus(found, sessionsByBook, sort).map((group) => (
              <section key={group.status} aria-labelledby={`status-${group.status}`}>
                <h2 id={`status-${group.status}`} className="mb-2 font-semibold">
                  {STATUS_LABELS[group.status]}{" "}
                  <span className="font-normal text-muted">{group.books.length}</span>
                </h2>
                {/* Search results keep their details, which a spine has no room for. */}
                {!query.trim() && (group.status === "reading" || group.status === "finished") ? (
                  <Bookshelf books={group.books} labelledBy={`status-${group.status}`} />
                ) : (
                  <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
                    {group.books.map((book) => (
                      <BookRow key={book.id} book={book} />
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </>
        )}
      </div>
    </Page>
  );
}

function BookRow({ book }: { book: Book }) {
  const { sessionsByBook } = useAppData();
  const page = currentPage(book, sessionsByBook.get(book.id) ?? []);

  function detail(): string {
    if (book.status === "finished" && book.finishedOn) {
      const rating = book.rating ? ` · ${describeRating(book.rating)}` : "";
      return `Finished ${formatDate(book.finishedOn)}${rating}`;
    }
    if (book.status === "want") return count(book.totalPages, "page");
    return `Page ${formatNumber(page)} of ${formatNumber(book.totalPages)}`;
  }

  return (
    <li>
      <Link
        to={`/books/${book.id}`}
        className="flex items-center gap-3 p-3 -outline-offset-2 hover:bg-sunken"
      >
        <Cover book={book} />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{book.title}</span>
          {book.author && <span className="block text-sm text-muted">{book.author}</span>}
          <span className="block text-sm text-muted">{detail()}</span>
        </span>
      </Link>
    </li>
  );
}
