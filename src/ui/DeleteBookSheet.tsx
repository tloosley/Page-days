import { useNavigate } from "react-router";
import { deleteBook, setStatus } from "../db/actions";
import { countPassages } from "../domain/passages";
import { count } from "../domain/text";
import { countWords } from "../domain/words";
import type { Book } from "../domain/types";
import { useAppData, useBook } from "./AppData";
import { FormError } from "./fields";
import { Sheet } from "./Sheet";
import { useSheets } from "./sheetContext";
import { useToast } from "./Toast";
import { useSave } from "./useSave";

export function DeleteBookSheet({ book }: { book: Book }) {
  const { challenges } = useAppData();
  const { sessions, passages, words } = useBook(book.id);
  const { close } = useSheets();
  const navigate = useNavigate();
  const toast = useToast();
  const { saving, error, run } = useSave();
  // Named even when quotes and thoughts are turned off, because deleting takes them too.
  const extras = [
    ...(passages.length > 0 ? [countPassages(passages.length)] : []),
    ...(words.length > 0 ? [countWords(words.length)] : []),
  ];
  const inChallenge = challenges.some(({ bookIds }) => bookIds.includes(book.id));
  const deleteLabel = new Intl.ListFormat("en-GB").format([
    "Delete book",
    ...(sessions.length > 0 ? [count(sessions.length, "session")] : []),
    ...extras,
  ]);
  const canAbandon = book.status !== "abandoned";

  async function remove() {
    const saved = await run(() => deleteBook(book.id));
    if (!saved) return;
    close();
    void navigate("/library", { replace: true });
    toast({ message: `Deleted ${book.title}.`, undo: saved.undo });
  }

  async function abandon() {
    const saved = await run(() => setStatus(book.id, "abandoned"));
    if (!saved) return;
    close();
    toast({ message: `Marked ${book.title} as abandoned.`, undo: saved.undo });
  }

  return (
    <Sheet title="Delete this book?" onClose={close}>
      <div className="space-y-4">
        <p>
          {sessions.length === 0
            ? `${book.title} has no reading sessions${extras.length === 0 ? ", so only the book will be deleted" : ""}.`
            : `This deletes ${book.title} and its ${count(sessions.length, "reading session")}. Those pages will also go from your grid, streaks and stats.`}
        </p>
        {extras.length > 0 && (
          <p>Its {new Intl.ListFormat("en-GB").format(extras)} will be deleted too.</p>
        )}
        {inChallenge && <p>It will no longer count towards your challenges.</p>}
        {canAbandon && (
          <p>If you’ve just stopped reading it, mark it as abandoned to keep your history.</p>
        )}
        <FormError message={error} />
        <div className="flex flex-col gap-3">
          {canAbandon && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={saving}
              onClick={() => void abandon()}
            >
              Mark as abandoned
            </button>
          )}
          <button
            type="button"
            className="btn btn-danger"
            disabled={saving}
            onClick={() => void remove()}
          >
            {deleteLabel}
          </button>
          <button type="button" className="btn btn-secondary" onClick={close}>
            Cancel
          </button>
        </div>
      </div>
    </Sheet>
  );
}
