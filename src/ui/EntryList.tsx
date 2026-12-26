import { Link } from "react-router";
import { deleteEntry, describeBookEffect } from "../db/actions";
import { describeError } from "../db/errors";
import { formatDate } from "../domain/dates";
import { pagesReached } from "../domain/progress";
import { count, formatNumber } from "../domain/text";
import type { Session } from "../domain/types";
import { useAppData } from "./AppData";
import { recoverFocus } from "./focus";
import { DeleteIcon, EditIcon } from "./icons";
import { useSheets } from "./sheetContext";
import { useToast } from "./Toast";

/** Entries for one day (titled by book) or for one book (titled by date). */
export function EntryList({ sessions, titleBy }: { sessions: readonly Session[]; titleBy: "book" | "date" }) {
  const { books, sessionsByBook } = useAppData();
  const { open } = useSheets();
  const toast = useToast();

  async function remove(session: Session) {
    try {
      const before = books.find((book) => book.id === session.bookId);
      const { value, undo } = await deleteEntry(session.id);
      const effect = describeBookEffect(before, value.book);
      toast({ message: `Deleted ${count(session.pages, "page")}.${effect}`, undo });
    } catch (error) {
      toast({ message: describeError(error) });
    }
    recoverFocus();
  }

  // Worked out once for each book, not once for each entry.
  const pages = new Map(
    books
      .filter((book) => sessions.some((session) => session.bookId === book.id))
      .map((book) => [book.id, pagesReached(book, sessionsByBook.get(book.id) ?? [])]),
  );

  return (
    <ul className="divide-y divide-line">
      {sessions.map((session) => {
        const book = books.find((other) => other.id === session.bookId);
        const title = book?.title ?? "";
        const reached = book && pages.get(book.id)?.get(session.id);
        const name = `${count(session.pages, "page")} of ${title}, ${formatDate(session.date)}`;
        return (
          <li key={session.id} className="flex items-start gap-1 py-2">
            <div className="min-w-0 flex-1 py-2">
              <p className="font-medium">
                {titleBy === "book" ? (
                  <Link to={`/books/${session.bookId}`} className="-my-2.5 inline-block min-w-11 py-2.5 underline-offset-4 hover:underline">
                    {title}
                  </Link>
                ) : (
                  formatDate(session.date)
                )}
              </p>
              <p className="text-sm text-muted">
                {count(session.pages, "page")}
                {reached !== undefined && `, to page ${formatNumber(reached)}`}
              </p>
              {session.note && <p className="mt-1 text-sm whitespace-pre-line">{session.note}</p>}
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Edit ${name}`}
              onClick={() => open({ kind: "entry", session })}
            >
              <EditIcon className="size-5" />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Delete ${name}`}
              onClick={() => void remove(session)}
            >
              <DeleteIcon className="size-5" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
