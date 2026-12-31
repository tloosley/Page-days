import { Link } from "react-router";
import { deleteWord } from "../db/actions";
import { describeError } from "../db/errors";
import { formatNumber } from "../domain/text";
import type { Book, Word } from "../domain/types";
import { recoverFocus } from "./focus";
import { DeleteIcon, EditIcon } from "./icons";
import { useSheets } from "./sheetContext";
import { useToast } from "./Toast";

/** Words with their meanings. `books` adds a link to the book each one came from. */
export function WordList({ words, books }: { words: readonly Word[]; books?: readonly Book[] }) {
  const { open } = useSheets();
  const toast = useToast();

  async function remove(word: Word) {
    try {
      const { undo } = await deleteWord(word.id);
      toast({ message: `Deleted “${word.word}”.`, undo });
    } catch (error) {
      toast({ message: describeError(error) });
    }
    recoverFocus();
  }

  return (
    <ul aria-label="New words" className="divide-y divide-line">
      {words.map((word) => {
        const book = books?.find((other) => other.id === word.bookId);
        return (
          <li key={word.id} className="pt-1 pb-3">
            <div className="flex items-center gap-1">
              <p className="min-w-0 flex-1 font-semibold">{word.word}</p>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Edit ${word.word}`}
                onClick={() => open({ kind: "word", bookId: word.bookId, word })}
              >
                <EditIcon className="size-5" />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Delete ${word.word}`}
                onClick={() => void remove(word)}
              >
                <DeleteIcon className="size-5" />
              </button>
            </div>
            {word.meaning ? (
              <p className="whitespace-pre-line">{word.meaning}</p>
            ) : (
              <p className="text-muted">No meaning yet</p>
            )}
            {(book || word.page !== undefined) && (
              <p className="text-sm text-muted">
                {book && (
                  <Link
                    to={`/books/${book.id}`}
                    className="inline-flex min-h-11 min-w-11 items-center underline underline-offset-4"
                  >
                    {book.title}
                  </Link>
                )}
                {book && word.page !== undefined && " · "}
                {word.page !== undefined && `${book ? "page" : "Page"} ${formatNumber(word.page)}`}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
