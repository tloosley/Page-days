import { useState, type ReactNode } from "react";
import { Navigate, useParams } from "react-router";
import { readAgain, setRating, setStatus, type Saved } from "../db/actions";
import { describeError } from "../db/errors";
import { describeRating, isLoggable, STATUS_LABELS } from "../domain/books";
import { formatDate } from "../domain/dates";
import { compareSessions } from "../domain/progress";
import { count } from "../domain/text";
import { compareWords } from "../domain/words";
import { BOOK_STATUSES, type Book, type BookStatus, type Rating, type Session, type Word } from "../domain/types";
import { useAppData, useBook } from "../ui/AppData";
import { BookProgress, Cover, EstimatedFinish } from "../ui/bookParts";
import { EntryList } from "../ui/EntryList";
import { Field, RatingInput } from "../ui/fields";
import { PlusIcon } from "../ui/icons";
import { Page } from "../ui/Page";
import { PagesChart } from "../ui/PagesChart";
import { PassageList } from "../ui/PassageList";
import { useSheets } from "../ui/sheetContext";
import { useToast } from "../ui/Toast";
import { WordList } from "../ui/WordList";

export function BookScreen() {
  const { id } = useParams();
  const { book, sessions, words } = useBook(id);
  if (!book) return <Navigate to="/library" replace />;
  return <BookDetails key={book.id} book={book} sessions={sessions} words={words} />;
}

function BookDetails({
  book,
  sessions,
  words,
}: {
  book: Book;
  sessions: readonly Session[];
  words: readonly Word[];
}) {
  const { books, settings, today } = useAppData();
  const { open } = useSheets();
  const toast = useToast();
  const [againId, setAgainId] = useState<string | null>(null);
  const history = [...sessions].sort(compareSessions).reverse();

  /** Saves straight away, with Undo, and reports a failure in the same place. */
  async function save(action: () => Promise<Saved<Book>>, message: string): Promise<Book | null> {
    try {
      const saved = await action();
      toast({ message, undo: saved.undo });
      return saved.value;
    } catch (error) {
      toast({ message: describeError(error) });
      return null;
    }
  }

  function changeStatus(status: BookStatus) {
    if (status === book.status) return;
    if (status === "finished") open({ kind: "finish", book });
    else void save(() => setStatus(book.id, status), `Moved to ${STATUS_LABELS[status]}.`);
  }

  function changeRating(rating: Rating | undefined) {
    void save(() => setRating(book.id, rating), rating ? `Rated ${describeRating(rating)}.` : "Rating cleared.");
  }

  async function startAgain() {
    const again = await save(() => readAgain(book.id), `Added ${book.title} to read again.`);
    if (again) setAgainId(again.id);
  }

  // The live data catches up just after the save, so wait for it before moving on.
  if (againId && books.some((other) => other.id === againId)) return <Navigate to={`/books/${againId}`} />;

  return (
    <Page title={book.title} subtitle={book.author} back={{ to: "/library", label: "Back to library" }}>
      <div className="space-y-6">
        <div className="flex gap-4">
          <Cover book={book} large />
          <div className="min-w-0 flex-1 space-y-2">
            <BookProgress book={book} sessions={sessions} />
            {book.status === "reading" && <EstimatedFinish book={book} sessions={sessions} />}
            {book.startedOn && <p className="text-sm">Started {formatDate(book.startedOn)}</p>}
            {book.status === "finished" && book.finishedOn && (
              <p className="text-sm">Finished {formatDate(book.finishedOn)}</p>
            )}
          </div>
        </div>

        {isLoggable(book) && (
          <button
            type="button"
            className="btn btn-primary w-full"
            onClick={() => open({ kind: "log", bookId: book.id })}
          >
            <PlusIcon className="size-5" />
            Log reading
          </button>
        )}

        <Field label="Status">
          {(props) => (
            <select
              {...props}
              className="field"
              value={book.status}
              onChange={(event) => changeStatus(event.target.value as BookStatus)}
            >
              {BOOK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Section title="Rating">
          <RatingInput value={book.rating} onChange={changeRating} />
        </Section>

        <Section title="Notes">
          {book.notes ? (
            <p className="whitespace-pre-line">{book.notes}</p>
          ) : (
            <p className="text-muted">No notes yet. Add some with “Edit book”.</p>
          )}
        </Section>

        {settings.showPassages && (
          <Section title="Quotes and thoughts">
            <PassageList bookId={book.id} />
          </Section>
        )}

        <Section title="New words">
          <button
            type="button"
            className="btn btn-secondary mt-2 w-full"
            onClick={() => open({ kind: "word", bookId: book.id })}
          >
            <PlusIcon className="size-5" />
            Add a word
          </button>
          {words.length > 0 && <WordList words={[...words].sort(compareWords)} />}
        </Section>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            className={`btn btn-secondary ${isLoggable(book) ? "col-span-2" : ""}`}
            onClick={() => open({ kind: "edit-book", book })}
          >
            Edit book
          </button>
          {!isLoggable(book) && (
            <button type="button" className="btn btn-secondary" onClick={() => void startAgain()}>
              Read again
            </button>
          )}
          <button
            type="button"
            className="btn col-span-2 text-danger underline-offset-4 hover:underline"
            onClick={() => open({ kind: "delete-book", book })}
          >
            Delete book
          </button>
        </div>

        {history.length > 0 && (
          <Section title="Reading over time">
            <PagesChart book={book} sessions={sessions} until={book.status === "reading" ? today : undefined} />
          </Section>
        )}

        <Section title="Reading sessions">
          {history.length > 0 ? (
            <>
              <p className="text-sm text-muted">{count(history.length, "session")}</p>
              <EntryList sessions={history} titleBy="date" />
            </>
          ) : (
            <p className="text-muted">Nothing logged for this book yet.</p>
          )}
        </Section>
      </div>
    </Page>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1 font-semibold">{title}</h2>
      {children}
    </section>
  );
}
