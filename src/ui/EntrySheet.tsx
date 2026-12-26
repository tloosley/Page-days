import { useState, type FormEvent } from "react";
import { describeBookEffect, updateEntry } from "../db/actions";
import { currentPage } from "../domain/progress";
import { count, parseWholeNumber } from "../domain/text";
import type { Session } from "../domain/types";
import { useAppData, useBook } from "./AppData";
import { DateInput, Field, FormError, NumberInput, TextInput } from "./fields";
import { Sheet } from "./Sheet";
import { useSheets } from "./sheetContext";
import { useToast } from "./Toast";
import { useSave } from "./useSave";

export function EntrySheet({ session }: { session: Session }) {
  const { today } = useAppData();
  const { book, sessions } = useBook(session.bookId);
  const { open, close } = useSheets();
  const toast = useToast();
  const { saving, error, run } = useSave();
  const [pages, setPages] = useState(String(session.pages));
  const [date, setDate] = useState(session.date);
  const [note, setNote] = useState(session.note ?? "");

  const dirty =
    pages !== String(session.pages) || date !== session.date || note !== (session.note ?? "");
  const others = sessions.filter((other) => other.id !== session.id);
  const most = book ? book.totalPages - currentPage(book, others) : 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!dirty) {
      close();
      return;
    }
    const saved = await run(() =>
      updateEntry(session.id, { pages: parseWholeNumber(pages), date, note }),
    );
    if (!saved) return;
    const notice = { message: `Entry updated.${describeBookEffect(book, saved.value.book)}`, undo: saved.undo };
    if (saved.value.reachedEnd) {
      open({ kind: "finish", book: saved.value.book, notice });
    } else {
      close();
      toast(notice);
    }
  }

  return (
    <Sheet title="Edit entry" onClose={close} dirty={dirty}>
      <form noValidate className="space-y-4" onSubmit={(event) => void submit(event)}>
        <p className="font-medium">{book?.title}</p>
        <Field label="Pages read" hint={`Up to ${count(most, "page")} for this entry.`}>
          {(props) => <NumberInput {...props} data-autofocus value={pages} onChange={setPages} />}
        </Field>
        <Field label="Date">
          {(props) => <DateInput {...props} max={today} value={date} onChange={setDate} />}
        </Field>
        <Field label="Note (optional)">
          {(props) => <TextInput {...props} value={note} onChange={setNote} />}
        </Field>
        <FormError message={error} />
        <button type="submit" className="btn btn-primary w-full" disabled={saving}>
          Save changes
        </button>
      </form>
    </Sheet>
  );
}
