import { useState, type FormEvent } from "react";
import { addEntry, describeBookEffect } from "../db/actions";
import { bookToLog, isLoggable, sortByRecentlyRead } from "../domain/books";
import { addDays, formatDate, isSmallHours, toLocalDate } from "../domain/dates";
import {
  checkEntryDate,
  currentPage,
  latestSession,
  pageOn,
  planEntry,
  type EntryMode,
} from "../domain/progress";
import { count, formatNumber, parseWholeNumber } from "../domain/text";
import type { Book, LocalDate } from "../domain/types";
import { useAppData } from "./AppData";
import { DateInput, Field, FormError, NumberInput, Segmented, TextInput } from "./fields";
import { Sheet } from "./Sheet";
import { useSheets } from "./sheetContext";
import { useToast } from "./Toast";
import { useSave } from "./useSave";

export function LogSheet({ bookId, date: initialDate }: { bookId?: string; date?: LocalDate }) {
  const { books, sessionsByBook, pagesByDate, today } = useAppData();
  const { open, close } = useSheets();
  const toast = useToast();
  const { saving, error, run } = useSave();

  const choices = sortByRecentlyRead(books.filter(isLoggable), sessionsByBook);
  const [chosenId, setChosenId] = useState(() => bookId ?? bookToLog(books, sessionsByBook)?.id);
  const [mode, setMode] = useState<EntryMode>("page");
  const [openedAt] = useState(() => new Date());
  const [chosenDate, setDate] = useState(initialDate);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [ticked, setTicked] = useState(false);

  const book = choices.find((choice) => choice.id === chosenId) ?? choices[0];
  const yesterday = addDays(today, -1);
  // Once offered, the choice stays while the sheet is open, but not into another day.
  const offerLastNight = !initialDate && isSmallHours(openedAt) && toLocalDate(openedAt) === today;
  const date = chosenDate ?? (offerLastNight && !pagesByDate.get(yesterday) ? yesterday : today);

  if (!book) {
    return (
      <Sheet title="Log reading" onClose={close}>
        <p className="mb-4">You have no books to read at the moment. Add one, or reopen one from your library.</p>
        <button type="button" className="btn btn-primary w-full" onClick={() => open({ kind: "add-book" })}>
          Add a book
        </button>
      </Sheet>
    );
  }

  const sessions = sessionsByBook.get(book.id) ?? [];
  const current = currentPage(book, sessions);
  const reached = pageOn(book, sessions, date);
  const lastPage = formatNumber(book.totalPages);
  const entered = parseWholeNumber(amount);
  const atEnd = current >= book.totalPages;
  const isLatest = !sessions.some((session) => session.date > date);
  const canFinish = isLatest && !atEnd;
  const finished = ticked && canFinish;
  // The entry to correct when the page typed is one the book has already passed.
  const wrongEntry =
    mode === "page" && entered !== null && entered <= reached && !atEnd
      ? latestSession(sessions.filter((session) => session.date <= date))
      : undefined;
  const plan = planEntry(book, sessions, { mode, amount: entered, date }, today);

  function hint(): string {
    if (!plan.ok) {
      return mode === "page" && date !== today && checkEntryDate(date, today).ok
        ? `You had reached page ${formatNumber(reached)} of ${lastPage} by ${formatDate(date)}.`
        : `You’re on page ${formatNumber(current)} of ${lastPage}.`;
    }
    const { pages, from, moved } = plan.value;
    if (mode === "pages") return `That takes you to page ${formatNumber(from + pages)} of ${lastPage}.`;
    return moved
      ? `That’s ${count(pages, "page")}, moved from your entry on ${formatDate(moved.session.date)}, which goes from ${formatNumber(moved.session.pages)} to ${formatNumber(moved.left)}.`
      : `That’s ${count(pages, "page")}, from page ${formatNumber(from)}.`;
  }

  /** What the number would be at the last page. */
  function allOf(book: Book, inMode: EntryMode): string {
    return String(inMode === "page" ? book.totalPages : book.totalPages - current);
  }

  /** Finishing usually means the last page, so that is filled in unless a number was typed. */
  function tick(book: Book, next: boolean) {
    setDate(date);
    setTicked(next);
    if (next && amount === "") setAmount(allOf(book, mode));
    if (!next && amount === allOf(book, mode)) setAmount("");
  }

  /** From the first keystroke the date stays put, so midnight can’t move the typing to another day. */
  function typing(set: (text: string) => void) {
    return (text: string) => {
      setDate(date);
      set(text);
    };
  }

  async function submit(event: FormEvent, id: string) {
    event.preventDefault();
    const saved = await run(() => addEntry({ bookId: id, mode, amount: entered, date, note }));
    if (!saved) return;
    const { book: updated, session, page, reachedEnd, moved } = saved.value;
    const source = moved ? `, moved from your entry on ${formatDate(moved.date)}` : "";
    const notice = {
      message: `Saved ${count(session.pages, "page")}${source}.${describeBookEffect(book, updated)}`,
      undo: saved.undo,
    };
    if (reachedEnd || finished) {
      open({ kind: "finish", book: updated, logged: { page, notice } });
    } else {
      close();
      toast(notice);
    }
  }

  return (
    <Sheet title="Log reading" onClose={close} dirty={amount !== "" || note !== "" || ticked}>
      <form noValidate className="space-y-4" onSubmit={(event) => void submit(event, book.id)}>
        {choices.length > 1 ? (
          <Field label="Book">
            {(props) => (
              <select
                {...props}
                className="field"
                value={book.id}
                onChange={(event) => {
                  setChosenId(event.target.value);
                  setAmount("");
                  setTicked(false);
                }}
              >
                {choices.map((choice) => (
                  <option key={choice.id} value={choice.id}>
                    {choice.title}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : (
          <p className="font-medium">{book.title}</p>
        )}

        {offerLastNight && (
          <Segmented<LocalDate>
            legend="Which day?"
            value={date}
            onChange={setDate}
            options={[
              { value: yesterday, label: "Last night" },
              { value: today, label: "Today" },
            ]}
          />
        )}

        <Segmented<EntryMode>
          legend="What to enter"
          value={mode}
          onChange={(next) => {
            setMode(next);
            setAmount(finished ? allOf(book, next) : "");
          }}
          options={[
            { value: "page", label: date === today ? "I’m now on page" : "I reached page" },
            { value: "pages", label: "Pages read" },
          ]}
        />

        <Field label={mode === "page" ? "Page number" : "Number of pages"} hint={hint()}>
          {(props) => (
            <NumberInput
              {...props}
              data-autofocus
              enterKeyHint="done"
              className="text-xl"
              value={amount}
              onChange={typing(setAmount)}
            />
          )}
        </Field>

        {canFinish && (
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-accent"
              checked={ticked}
              onChange={(event) => tick(book, event.target.checked)}
            />
            I finished the book
          </label>
        )}
        {atEnd && (
          <button
            type="button"
            className="btn btn-secondary w-full"
            onClick={() => open({ kind: "finish", book })}
          >
            Mark as finished
          </button>
        )}

        <Field label="Date" hint={date === today ? "Today" : undefined}>
          {(props) => <DateInput {...props} max={today} value={date} onChange={setDate} />}
        </Field>

        <Field label="Note (optional)">
          {(props) => <TextInput {...props} value={note} onChange={typing(setNote)} />}
        </Field>

        {/* Pinned, so that Save and any problem stay above the phone's keyboard. */}
        <div className="sticky bottom-0 -mx-1 -mb-4 space-y-2 bg-paper px-1 pt-2 pb-4">
          <FormError message={error} />
          {error && wrongEntry && (
            <button
              type="button"
              className="btn btn-secondary w-full"
              onClick={() => open({ kind: "entry", session: wrongEntry })}
            >
              Correct your last entry
            </button>
          )}
          <button type="submit" className="btn btn-primary w-full" disabled={saving}>
            Save
          </button>
        </div>
      </form>
    </Sheet>
  );
}
