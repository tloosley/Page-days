import { useState, type FormEvent } from "react";
import { addEntry } from "../db/actions";
import { isLoggable, sortByRecentlyRead } from "../domain/books";
import { checkPages, currentPage, pagesFromNowOnPage } from "../domain/progress";
import { count, formatNumber, parseWholeNumber } from "../domain/text";
import type { LocalDate } from "../domain/types";
import { useAppData } from "./AppData";
import { DateInput, Field, FormError, NumberInput, Segmented, TextInput } from "./fields";
import { Sheet } from "./Sheet";
import { useSheets } from "./sheetContext";
import { useToast } from "./Toast";
import { useSave } from "./useSave";

type Mode = "page" | "pages";

export function LogSheet({ bookId, date: initialDate }: { bookId?: string; date?: LocalDate }) {
  const { books, sessionsByBook, today } = useAppData();
  const { open, close } = useSheets();
  const toast = useToast();
  const { saving, error, run } = useSave();

  const choices = sortByRecentlyRead(books.filter(isLoggable), sessionsByBook);
  const [chosenId, setChosenId] = useState(bookId ?? choices[0]?.id);
  const [chosenMode, setMode] = useState<Mode>("page");
  const [chosenDate, setDate] = useState(initialDate);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  const book = choices.find((choice) => choice.id === chosenId) ?? choices[0];
  const date = chosenDate ?? today;
  const mode = date === today ? chosenMode : "pages";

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

  const current = currentPage(book, sessionsByBook.get(book.id) ?? []);
  const entered = parseWholeNumber(amount);
  const checked =
    mode === "page" ? pagesFromNowOnPage(book, current, entered) : checkPages(book, current, entered);

  function hint(): string {
    if (!checked.ok) return `You’re on page ${formatNumber(current)} of ${formatNumber(book?.totalPages ?? 0)}.`;
    return mode === "page"
      ? `That’s ${count(checked.value, "page")}, from page ${formatNumber(current)}.`
      : `That takes you to page ${formatNumber(current + checked.value)} of ${formatNumber(book?.totalPages ?? 0)}.`;
  }

  async function submit(event: FormEvent, id: string) {
    event.preventDefault();
    const saved = await run(() => addEntry({ bookId: id, mode, amount: entered, date, note }));
    if (!saved) return;
    const { book: updated, session, reachedEnd } = saved.value;
    const notice = { message: `Saved ${count(session.pages, "page")}.`, undo: saved.undo };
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

        <Segmented<Mode>
          legend="What to enter"
          value={mode}
          onChange={(next) => {
            setMode(next);
            setAmount("");
          }}
          options={[
            { value: "page", label: "I’m now on page", disabled: date !== today },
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
              onChange={setAmount}
            />
          )}
        </Field>

        <Field
          label="Date"
          hint={date === today ? "Today" : "For a past date, enter the number of pages read."}
        >
          {(props) => (
            <DateInput
              {...props}
              max={today}
              value={date}
              onChange={(next) => {
                // The number means something different in the other mode.
                if ((next === today ? chosenMode : "pages") !== mode) setAmount("");
                setDate(next === today ? undefined : next);
              }}
            />
          )}
        </Field>

        <Field label="Note (optional)">
          {(props) => <TextInput {...props} value={note} onChange={setNote} />}
        </Field>

        <FormError message={error} />
        <button type="submit" className="btn btn-primary w-full" disabled={saving}>
          Save
        </button>
      </form>
    </Sheet>
  );
}
