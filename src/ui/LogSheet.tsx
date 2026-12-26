import { useState, type FormEvent } from "react";
import { addEntry } from "../db/actions";
import { isLoggable, sortByRecentlyRead } from "../domain/books";
import { addDays, formatDate, isSmallHours, toLocalDate } from "../domain/dates";
import { checkEntryDate, currentPage, pageOn, planEntry, type EntryMode } from "../domain/progress";
import { count, formatNumber, parseWholeNumber } from "../domain/text";
import type { LocalDate } from "../domain/types";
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
  const [chosenId, setChosenId] = useState(bookId ?? choices[0]?.id);
  const [mode, setMode] = useState<EntryMode>("page");
  const [openedAt] = useState(() => new Date());
  const [chosenDate, setDate] = useState(initialDate);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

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

  function changeDate(next: LocalDate) {
    // "I’m now on page" and "I reached page" are different claims.
    if (mode === "page" && (next === today) !== (date === today)) setAmount("");
    setDate(next);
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
    const { book: updated, session, reachedEnd, movedFrom } = saved.value;
    const moved = movedFrom ? `, moved from your entry on ${formatDate(movedFrom.date)}` : "";
    const notice = { message: `Saved ${count(session.pages, "page")}${moved}.`, undo: saved.undo };
    if (reachedEnd) {
      open({ kind: "finish", book: updated, notice });
    } else {
      close();
      toast(notice);
    }
  }

  return (
    <Sheet title="Log reading" onClose={close} dirty={amount !== "" || note !== ""}>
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

        <Segmented<EntryMode>
          legend="What to enter"
          value={mode}
          onChange={(next) => {
            setMode(next);
            setAmount("");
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

        {offerLastNight && (
          <Segmented<LocalDate>
            legend="Which day?"
            value={date}
            onChange={changeDate}
            options={[
              { value: yesterday, label: "Last night" },
              { value: today, label: "Today" },
            ]}
          />
        )}

        <Field label="Date" hint={date === today ? "Today" : undefined}>
          {(props) => <DateInput {...props} max={today} value={date} onChange={changeDate} />}
        </Field>

        <Field label="Note (optional)">
          {(props) => <TextInput {...props} value={note} onChange={typing(setNote)} />}
        </Field>

        <FormError message={error} />
        <button type="submit" className="btn btn-primary w-full" disabled={saving}>
          Save
        </button>
      </form>
    </Sheet>
  );
}
