import { Link } from "react-router";
import { colourHex, describeRating } from "../domain/books";
import { formatDate } from "../domain/dates";
import { currentPage } from "../domain/progress";
import { formatNumber } from "../domain/text";
import type { Book } from "../domain/types";
import { useAppData } from "./AppData";

/**
 * Books standing on shelves, in as many rows as they need. Finished books show their spines,
 * and the others face out with their progress. `styles.css` draws the boards.
 */
export function Bookshelf({ books, labelledBy }: { books: readonly Book[]; labelledBy: string }) {
  return (
    <ul aria-labelledby={labelledBy} className="shelf flex flex-wrap rounded-xl border border-line px-2">
      {books.map((book) => (
        <li key={book.id} className="flex items-end">
          {book.status === "finished" ? <SpineLink book={book} /> : <CoverLink book={book} />}
        </li>
      ))}
    </ul>
  );
}

const LINK =
  "shelf-book relative flex overflow-hidden text-white outline-offset-1 focus-visible:z-10 focus-visible:outline-ink";

/** Thicker for longer books, from 44 to 64 pixels, and of slightly different heights. */
function spineSize({ id, totalPages }: Book) {
  const variety = [...id].reduce((sum, character) => sum + character.charCodeAt(0), 0) % 4;
  return { width: 44 + Math.min(20, Math.floor(totalPages / 40)), height: 150 + variety * 6 };
}

function SpineLink({ book }: { book: Book }) {
  const finished = book.finishedOn ? `, finished ${formatDate(book.finishedOn)}` : "";
  const rating = book.rating ? `, ${describeRating(book.rating)}` : "";
  return (
    <Link
      to={`/books/${book.id}`}
      style={{ backgroundColor: colourHex(book.colour), ...spineSize(book) }}
      className={`${LINK} mr-0.5 flex-col items-center rounded-t-sm border-l-4 border-black/25`}
    >
      <span className="mt-1.5 h-1 w-full shrink-0 border-y border-white/40" />
      <span className="flex min-h-0 flex-1 flex-col items-center justify-center py-1 leading-tight [writing-mode:vertical-rl]">
        <span className="max-h-full truncate text-[13px] font-semibold">{book.title}</span>
        {book.author && <span className="max-h-full truncate text-[11px]">{book.author}</span>}
      </span>
      <span className="mb-1.5 h-1 w-full shrink-0 border-y border-white/40" />
      <span className="sr-only">{`${finished}${rating}`}</span>
    </Link>
  );
}

function CoverLink({ book }: { book: Book }) {
  const { sessionsByBook } = useAppData();
  const page = currentPage(book, sessionsByBook.get(book.id) ?? []);
  const percent = Math.floor((page / book.totalPages) * 100);
  return (
    <Link
      to={`/books/${book.id}`}
      style={{ backgroundColor: colourHex(book.colour) }}
      className={`${LINK} mr-2 h-40 w-24 flex-col rounded-t-sm rounded-r-md border-l-4 border-black/25 px-1 py-2 text-center`}
    >
      <span className="line-clamp-4 text-[13px] leading-tight hyphens-auto font-semibold">{book.title}</span>
      {book.author && <span className="mt-1 line-clamp-2 text-[11px] leading-tight">{book.author}</span>}
      <span className="sr-only">
        {`, page ${formatNumber(page)} of ${formatNumber(book.totalPages)}, `}
      </span>
      <span className="mt-auto pt-1 text-xs">{percent}%</span>
      <span className="mx-1 mt-0.5 h-1.5 shrink-0 overflow-hidden rounded-full bg-black/30">
        <span className="block h-full rounded-full bg-white" style={{ width: `${percent}%` }} />
      </span>
    </Link>
  );
}
