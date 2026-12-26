import { describeRating } from "../domain/books";
import { dateParts, startOfYear } from "../domain/dates";
import { bookGoalFor } from "../domain/goals";
import { sumPages } from "../domain/progress";
import { count } from "../domain/text";
import type { Book } from "../domain/types";
import { summarise } from "../domain/year";
import { useAppData } from "./AppData";
import { Cover, Spine } from "./bookParts";
import { TickIcon } from "./icons";
import { Sheet } from "./Sheet";
import { useSheets } from "./sheetContext";
import { useToast, type Notice } from "./Toast";

const LEAVES = [0, 1, 2, 3];
/** As many as fit across the narrowest phone. */
const MOST_ON_SHELF = 14;

/** Marks the moment a book is finished: it closes, and takes its place among the year's books. */
export function FinishedSheet({ book, notice }: { book: Book; notice: Notice }) {
  const { books, sessions, sessionsByBook, settings, today } = useAppData();
  const { close } = useSheets();
  const toast = useToast();

  const finishedOn = book.finishedOn ?? today;
  const { year } = dateParts(finishedOn);
  // The live data may not have caught up with this book yet, so it is added by hand.
  const others = summarise(books, sessions, { from: startOfYear(finishedOn), to: `${year}-12-31` })
    .finished.filter((other) => other.id !== book.id);
  const total = others.length + 1;
  const goal = bookGoalFor(settings.bookGoals, year);

  const entries = sessionsByBook.get(book.id) ?? [];
  const days = new Set(entries.map((entry) => entry.date)).size;

  function done() {
    close();
    toast(notice);
  }

  return (
    <Sheet title="Finished" onClose={done}>
      <div className="flex flex-col items-center gap-4 text-center">
        <ClosingBook book={book} />
        <div>
          <p className="text-xl font-semibold">{book.title}</p>
          {book.author && <p className="text-muted">{book.author}</p>}
          {book.rating && <p className="text-muted">{describeRating(book.rating)}</p>}
        </div>
        <p>
          {entries.length > 0
            ? `You read ${count(sumPages(entries), "page")} on ${count(days, "day")}.`
            : `${count(book.totalPages, "page")}.`}{" "}
          {goal
            ? `That’s ${total} of ${count(goal, "book")} for ${year}.`
            : `That’s ${count(total, "book")} finished in ${year}.`}
        </p>
        <div aria-hidden="true" className="flex max-w-full gap-1 border-b-2 border-control px-2">
          {others.slice(1 - MOST_ON_SHELF).map((other) => (
            <Spine key={other.id} book={other} />
          ))}
          <Spine book={book} className="finish-spine" />
        </div>
        <button type="button" className="btn btn-primary w-full" onClick={done} data-autofocus>
          Done
        </button>
      </div>
    </Sheet>
  );
}

/** Drawn closed. Where motion is welcome, `styles.css` starts it open and turns the last pages. */
function ClosingBook({ book }: { book: Book }) {
  return (
    <div aria-hidden="true" className="finish-book relative my-2 h-24 w-16">
      <span className="absolute inset-y-0.5 right-0 left-0.5 rounded-r-md border border-line bg-white" />
      {LEAVES.map((leaf) => (
        <span
          key={leaf}
          className="finish-leaf absolute inset-y-0.5 right-0.5 left-0.5 rounded-r-md border border-line bg-white"
          style={{ animationDelay: `${250 + leaf * 130}ms` }}
        />
      ))}
      <span className="finish-cover absolute inset-0 flex">
        <Cover book={book} large />
      </span>
      <span className="finish-tick absolute -right-3 -bottom-3 flex size-9 items-center justify-center rounded-full border-2 border-paper bg-accent text-on-accent">
        <TickIcon className="size-5" />
      </span>
    </div>
  );
}
