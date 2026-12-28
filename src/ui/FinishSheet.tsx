import { useState, type FormEvent } from "react";
import { finishBook } from "../db/actions";
import { currentPage, latestSession } from "../domain/progress";
import { formatNumber } from "../domain/text";
import type { Book, Rating } from "../domain/types";
import { useAppData } from "./AppData";
import { DateInput, Field, FormError, RatingInput } from "./fields";
import { Sheet } from "./Sheet";
import { useSheets } from "./sheetContext";
import { useToast, type Notice } from "./Toast";
import { useSave } from "./useSave";

export function FinishSheet({
  book,
  logged,
}: {
  book: Book;
  logged?: { page: number; notice: Notice };
}) {
  const { today, sessionsByBook } = useAppData();
  const { open, close } = useSheets();
  const toast = useToast();
  const { saving, error, run } = useSave();
  const sessions = sessionsByBook.get(book.id) ?? [];
  // The entry that got here may still be on its way from the database.
  const page = logged?.page ?? currentPage(book, sessions);

  const [chosenDate, setDate] = useState<string | null>(null);
  const [rating, setRating] = useState<Rating | undefined>(book.rating);
  const finishedOn = chosenDate ?? latestSession(sessions)?.date ?? today;

  function dismiss() {
    close();
    if (logged) toast(logged.notice);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const saved = await run(() => finishBook(book.id, finishedOn, rating));
    if (!saved) return;
    open({
      kind: "finished",
      book: saved.value,
      notice: { message: `Finished ${book.title}.`, undo: saved.undo },
    });
  }

  return (
    <Sheet title="Mark as finished?" onClose={dismiss} dirty={chosenDate !== null || rating !== book.rating}>
      <form noValidate className="space-y-4" onSubmit={(event) => void submit(event)}>
        <p>
          {page >= book.totalPages
            ? `You’ve reached the last page of ${book.title}.`
            : `You’re on page ${formatNumber(page)} of ${formatNumber(book.totalPages)} of ${book.title}. You can still mark it as finished.`}
        </p>
        <Field label="Finished on">
          {(props) => <DateInput {...props} max={today} value={finishedOn} onChange={setDate} />}
        </Field>
        <div>
          <p className="font-medium">Rating (optional)</p>
          <RatingInput value={rating} onChange={setRating} />
        </div>
        <FormError message={error} />
        <div className="flex gap-3">
          <button type="button" className="btn btn-secondary flex-1" onClick={dismiss}>
            Not yet
          </button>
          <button type="submit" className="btn btn-primary flex-1" disabled={saving} data-autofocus>
            Mark as finished
          </button>
        </div>
      </form>
    </Sheet>
  );
}
