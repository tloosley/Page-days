import { useState, type FormEvent } from "react";
import { addWord, updateWord } from "../db/actions";
import { formatNumber, parseWholeNumber } from "../domain/text";
import type { Word } from "../domain/types";
import { useBook } from "./AppData";
import { Field, FormError, NumberInput, TextArea, TextInput } from "./fields";
import { Sheet } from "./Sheet";
import { useSheets } from "./sheetContext";
import { useToast } from "./Toast";
import { useSave } from "./useSave";

/** Adds a word to a book, or edits `saved`. */
export function WordSheet({ bookId, saved }: { bookId: string; saved?: Word }) {
  const { book } = useBook(bookId);
  const { close } = useSheets();
  const toast = useToast();
  const { saving, error, run } = useSave();
  const before = {
    word: saved?.word ?? "",
    meaning: saved?.meaning ?? "",
    page: saved?.page === undefined ? "" : String(saved.page),
  };
  const [word, setWord] = useState(before.word);
  const [meaning, setMeaning] = useState(before.meaning);
  const [page, setPage] = useState(before.page);
  const dirty = word !== before.word || meaning !== before.meaning || page !== before.page;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saved && !dirty) {
      close();
      return;
    }
    const details = { word, meaning, page: page.trim() ? parseWholeNumber(page) : undefined };
    const done = await run(() => (saved ? updateWord(saved.id, details) : addWord({ bookId, ...details })));
    if (!done) return;
    close();
    toast({ message: `${saved ? "Updated" : "Added"} “${done.value.word}”.`, undo: done.undo });
  }

  return (
    <Sheet title={saved ? "Edit word" : "Add a word"} onClose={close} dirty={dirty}>
      <form noValidate className="space-y-4" onSubmit={(event) => void submit(event)}>
        <p className="font-medium">{book?.title}</p>
        <Field label="Word">
          {(props) => <TextInput {...props} data-autofocus value={word} onChange={setWord} />}
        </Field>
        <Field label="Meaning (optional)" hint="You can add this later. Words with a meaning can be tested.">
          {(props) => <TextArea {...props} rows={3} value={meaning} onChange={setMeaning} />}
        </Field>
        <Field
          label="Page (optional)"
          hint={book && `This book’s last page is ${formatNumber(book.totalPages)}.`}
        >
          {(props) => <NumberInput {...props} value={page} onChange={setPage} />}
        </Field>
        <FormError message={error} />
        <button type="submit" className="btn btn-primary w-full" disabled={saving}>
          {saved ? "Save changes" : "Save"}
        </button>
      </form>
    </Sheet>
  );
}
