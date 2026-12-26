import { useState } from "react";
import { Link } from "react-router";
import { describeRating, groupByStatus, matchesSearch, STATUS_LABELS } from "../domain/books";
import { formatDate } from "../domain/dates";
import { currentPage } from "../domain/progress";
import { count, formatNumber } from "../domain/text";
import type { Book } from "../domain/types";
import { useAppData } from "../ui/AppData";
import { Cover } from "../ui/bookParts";
import { Bookshelf } from "../ui/Bookshelf";
import { Field, TextInput } from "../ui/fields";
import { PlusIcon } from "../ui/icons";
import { Page } from "../ui/Page";
import { useSheets } from "../ui/sheetContext";

export function LibraryScreen() {
  const { books, sessionsByBook, settings } = useAppData();
  const { open } = useSheets();
  const [query, setQuery] = useState("");
  const found = books.filter((book) => matchesSearch(book, query));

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

        {books.length === 0 ? (
          <p className="text-muted">Your books will appear here, grouped by status.</p>
        ) : (
          <>
            <Field label="Search by title or author">
              {(props) => <TextInput {...props} type="search" value={query} onChange={setQuery} />}
            </Field>
            <p role="status" className={query.trim() ? "text-muted" : "sr-only"}>
              {query.trim() &&
                (found.length === 0
                  ? "No books match your search."
                  : `${count(found.length, "book")} found.`)}
            </p>
            {groupByStatus(found, sessionsByBook).map((group) => (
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
