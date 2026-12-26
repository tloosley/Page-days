import { useState, type FormEvent } from "react";
import { addPassage, updatePassage } from "../db/actions";
import { PASSAGE_LABELS } from "../domain/passages";
import { formatNumber, parseWholeNumber } from "../domain/text";
import { PASSAGE_KINDS, type Passage, type PassageKind } from "../domain/types";
import { useBook } from "./AppData";
import { Field, FormError, NumberInput, Segmented, TextArea } from "./fields";
import { Sheet } from "./Sheet";
import { useSheets } from "./sheetContext";
import { useToast } from "./Toast";
import { useSave } from "./useSave";

/** Adds a quote or thought to a book, or edits `passage`. */
export function PassageSheet({ bookId, passage }: { bookId: string; passage?: Passage }) {
  const { book } = useBook(bookId);
  const { close } = useSheets();
  const toast = useToast();
  const { saving, error, run } = useSave();
  const saved = {
    kind: passage?.kind ?? "quote",
    text: passage?.text ?? "",
    page: passage?.page === undefined ? "" : String(passage.page),
  };
  const [kind, setKind] = useState<PassageKind>(saved.kind);
  const [text, setText] = useState(saved.text);
  const [page, setPage] = useState(saved.page);
  const dirty = kind !== saved.kind || text !== saved.text || page !== saved.page;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (passage && !dirty) {
      close();
      return;
    }
    const details = { kind, text, page: page.trim() ? parseWholeNumber(page) : undefined };
    const done = await run(() =>
      passage ? updatePassage(passage.id, details) : addPassage({ bookId, ...details }),
    );
    if (!done) return;
    close();
    toast({ message: `${PASSAGE_LABELS[kind]} ${passage ? "updated" : "added"}.`, undo: done.undo });
  }

  return (
    <Sheet
      title={passage ? `Edit ${passage.kind}` : "Add a quote or thought"}
      onClose={close}
      dirty={dirty}
    >
      <form noValidate className="space-y-4" onSubmit={(event) => void submit(event)}>
        <p className="font-medium">{book?.title}</p>
        <Segmented<PassageKind>
          legend="Kind"
          value={kind}
          onChange={setKind}
          options={PASSAGE_KINDS.map((value) => ({ value, label: PASSAGE_LABELS[value] }))}
        />
        <Field label="Text">
          {(props) => <TextArea {...props} data-autofocus rows={5} value={text} onChange={setText} />}
        </Field>
        <Field
          label="Page (optional)"
          hint={book && `This book’s last page is ${formatNumber(book.totalPages)}.`}
        >
          {(props) => <NumberInput {...props} value={page} onChange={setPage} />}
        </Field>
        <FormError message={error} />
        <button type="submit" className="btn btn-primary w-full" disabled={saving}>
          {passage ? "Save changes" : "Save"}
        </button>
      </form>
    </Sheet>
  );
}
