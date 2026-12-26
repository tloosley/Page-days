import { useNavigate } from "react-router";
import { deleteBook, setStatus } from "../db/actions";
import { count } from "../domain/text";
import type { Book } from "../domain/types";
import { useBook } from "./AppData";
import { FormError } from "./fields";
import { Sheet } from "./Sheet";
import { useSheets } from "./sheetContext";
import { useToast } from "./Toast";
import { useSave } from "./useSave";

export function DeleteBookSheet({ book }: { book: Book }) {
  const { sessions } = useBook(book.id);
  const { close } = useSheets();
  const navigate = useNavigate();
  const toast = useToast();
  const { saving, error, run } = useSave();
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
            ? `${book.title} has no reading sessions, so only the book will be deleted.`
            : `This deletes ${book.title} and its ${count(sessions.length, "reading session")}. Those pages will also go from your grid, streaks and stats.`}
        </p>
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
            {sessions.length === 0
              ? "Delete book"
              : `Delete book and ${count(sessions.length, "session")}`}
          </button>
          <button type="button" className="btn btn-secondary" onClick={close}>
            Cancel
          </button>
        </div>
      </div>
    </Sheet>
  );
}
