import { useState, type FormEvent } from "react";
import { describeBookEffect, updateEntry, type EntryEdit } from "../db/actions";
import { formatDate } from "../domain/dates";
import { planEdit, type EntryMode } from "../domain/progress";
import { count, formatNumber, parseWholeNumber } from "../domain/text";
import type { Session } from "../domain/types";
import { useAppData, useBook } from "./AppData";
import { DateInput, Field, FormError, NumberInput, Segmented, TextInput } from "./fields";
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
  const [mode, setMode] = useState<EntryMode>("page");
  // Null until typed in, so that the page shown follows the date.
  const [typed, setTyped] = useState<string | null>(null);
  const [date, setDate] = useState(session.date);
  const [note, setNote] = useState(session.note ?? "");

  const dirty = typed !== null || date !== session.date || note !== (session.note ?? "");
  // An entry whose number has not been touched keeps its pages, even on another date.
  const edit: Pick<EntryEdit, "mode" | "amount" | "date"> =
    typed === null
      ? { mode: "pages", amount: session.pages, date }
      : { mode, amount: parseWholeNumber(typed), date };
  const plan = book && planEdit(book, sessions, session, edit, today);
  const unchanged = plan?.ok ? plan.value.from + plan.value.pages : null;
  const amount = typed ?? String(mode === "pages" ? session.pages : (unchanged ?? ""));

  function hint(): string {
    if (!plan?.ok || !book) return "";
    const { pages, from, moved } = plan.value;
    if (mode === "pages") return `That takes you to page ${formatNumber(from + pages)} of ${formatNumber(book.totalPages)}.`;
    const change = moved
      ? ` Your next entry, on ${formatDate(moved.session.date)}, goes from ${formatNumber(moved.session.pages)} to ${formatNumber(moved.left)}, so later page numbers stay the same.`
      : "";
    return `That’s ${count(pages, "page")}, from page ${formatNumber(from)}.${change}`;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!dirty) {
      close();
      return;
    }
    const saved = await run(() => updateEntry(session.id, { ...edit, note }));
    if (!saved) return;
    const { book: updated, page, reachedEnd, moved } = saved.value;
    const alsoChanged = moved ? ` So was your entry on ${formatDate(moved.date)}.` : "";
    const notice = {
      message: `Entry updated.${alsoChanged}${describeBookEffect(book, updated)}`,
      undo: saved.undo,
    };
    if (reachedEnd) {
      open({ kind: "finish", book: updated, logged: { page, notice } });
    } else {
      close();
      toast(notice);
    }
  }

  return (
    <Sheet title="Edit entry" onClose={close} dirty={dirty}>
      <form noValidate className="space-y-4" onSubmit={(event) => void submit(event)}>
        <p className="font-medium">{book?.title}</p>
        <Segmented<EntryMode>
          legend="What to enter"
          value={mode}
          onChange={(next) => {
            setMode(next);
            setTyped(null);
          }}
          options={[
            { value: "page", label: "I reached page" },
            { value: "pages", label: "Pages read" },
          ]}
        />
        <Field label={mode === "page" ? "Page number" : "Number of pages"} hint={hint()}>
          {(props) => <NumberInput {...props} data-autofocus value={amount} onChange={setTyped} />}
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
