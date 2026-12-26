import { useState, type FormEvent } from "react";
import { addBook, updateBook } from "../db/actions";
import { BOOK_COLOUR_KEYS, BOOK_COLOURS, STATUS_LABELS } from "../domain/books";
import { parseWholeNumber } from "../domain/text";
import { BOOK_STATUSES, type Book } from "../domain/types";
import { useAppData } from "./AppData";
import { DateInput, Field, FormError, NumberInput, TextArea, TextInput } from "./fields";
import { useFormGuard } from "./formGuard";
import { Sheet } from "./Sheet";
import { useSheets } from "./sheetContext";
import { useToast } from "./Toast";
import { useSave } from "./useSave";

/** Adds a book, or edits `book`. An existing book's status is changed on its own page. */
export function BookForm({
  book,
  onDone,
  onDirty,
}: {
  book?: Book;
  onDone?: () => void;
  onDirty?: () => void;
}) {
  const { books, today } = useAppData();
  const toast = useToast();
  const { saving, error, run } = useSave();
  const [dirty, setDirty] = useState(false);
  const [form, setForm] = useState(() => ({
    title: book?.title ?? "",
    author: book?.author ?? "",
    totalPages: book ? String(book.totalPages) : "",
    startPage: String(book?.startPage ?? 0),
    colour: book?.colour ?? BOOK_COLOUR_KEYS[books.length % BOOK_COLOUR_KEYS.length] ?? "moss",
    status: book?.status ?? "reading",
    notes: book?.notes ?? "",
    startedOn: book?.startedOn ?? "",
    finishedOn: book?.finishedOn ?? today,
  }));
  useFormGuard(dirty);

  function set(key: keyof typeof form) {
    return (value: string) => {
      setForm((previous) => ({ ...previous, [key]: value }));
      setDirty(true);
      onDirty?.();
    };
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const details = {
      ...form,
      totalPages: parseWholeNumber(form.totalPages),
      startPage: parseWholeNumber(form.startPage),
      startedOn: form.startedOn || undefined,
    };
    const saved = await run(() => (book ? updateBook(book.id, details) : addBook(details)));
    if (!saved) return;
    onDone?.();
    toast({
      message: book ? "Changes saved." : `Added ${saved.value.title}.`,
      undo: saved.undo,
    });
  }

  return (
    <form noValidate className="space-y-4" onSubmit={(event) => void submit(event)}>
      <Field label="Title">
        {(props) => (
          <TextInput {...props} data-autofocus required value={form.title} onChange={set("title")} />
        )}
      </Field>
      <Field label="Author (optional)">
        {(props) => <TextInput {...props} value={form.author} onChange={set("author")} />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Total pages">
          {(props) => (
            <NumberInput {...props} required value={form.totalPages} onChange={set("totalPages")} />
          )}
        </Field>
        <Field label="Starting page" hint="0 for the beginning">
          {(props) => <NumberInput {...props} value={form.startPage} onChange={set("startPage")} />}
        </Field>
      </div>

      {!book && (
        <Field label="Status">
          {(props) => (
            <select
              {...props}
              className="field"
              value={form.status}
              onChange={(event) => set("status")(event.target.value)}
            >
              {BOOK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      {book && (
        <Field label="Started on (optional)">
          {(props) => (
            <DateInput {...props} max={today} value={form.startedOn} onChange={set("startedOn")} />
          )}
        </Field>
      )}
      {form.status === "finished" && (
        <Field label="Finished on">
          {(props) => (
            <DateInput {...props} max={today} value={form.finishedOn} onChange={set("finishedOn")} />
          )}
        </Field>
      )}

      <fieldset>
        <legend className="mb-1 font-medium">Colour</legend>
        <div className="flex flex-wrap gap-1">
          {BOOK_COLOUR_KEYS.map((key) => (
            <label
              key={key}
              title={BOOK_COLOURS[key].label}
              className="flex size-11 items-center justify-center rounded-lg border-2 border-transparent has-checked:border-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="colour"
                className="sr-only"
                aria-label={BOOK_COLOURS[key].label}
                checked={form.colour === key}
                onChange={() => set("colour")(key)}
              />
              <span
                className="size-8 rounded-md"
                style={{ backgroundColor: BOOK_COLOURS[key].hex }}
              />
            </label>
          ))}
        </div>
      </fieldset>

      {book && (
        <Field label="Notes (optional)">
          {(props) => <TextArea {...props} rows={4} value={form.notes} onChange={set("notes")} />}
        </Field>
      )}

      <FormError message={error} />
      <button type="submit" className="btn btn-primary w-full" disabled={saving}>
        {book ? "Save changes" : "Add book"}
      </button>
    </form>
  );
}

export function BookSheet({ book }: { book?: Book }) {
  const { close } = useSheets();
  const [dirty, setDirty] = useState(false);
  return (
    <Sheet title={book ? "Edit book" : "Add a book"} onClose={close} dirty={dirty}>
      <BookForm book={book} onDone={close} onDirty={() => setDirty(true)} />
    </Sheet>
  );
}
