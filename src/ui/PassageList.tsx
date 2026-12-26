import { deletePassage } from "../db/actions";
import { describeError } from "../db/errors";
import { comparePassages, describePassage, excerpt, PASSAGE_LABELS } from "../domain/passages";
import type { Passage } from "../domain/types";
import { useBook } from "./AppData";
import { recoverFocus } from "./focus";
import { DeleteIcon, EditIcon, PlusIcon } from "./icons";
import { useSheets } from "./sheetContext";
import { useToast } from "./Toast";

/** Everything kept for one book, in page order, with a button to add more. */
export function PassageList({ bookId }: { bookId: string }) {
  const { passages } = useBook(bookId);
  const { open } = useSheets();
  const toast = useToast();

  async function remove(passage: Passage) {
    try {
      const { undo } = await deletePassage(passage.id);
      toast({ message: `${PASSAGE_LABELS[passage.kind]} deleted.`, undo });
    } catch (error) {
      toast({ message: describeError(error) });
    }
    recoverFocus();
  }

  return (
    <>
      <button
        type="button"
        className="btn btn-secondary mt-2 w-full"
        onClick={() => open({ kind: "passage", bookId })}
      >
        <PlusIcon className="size-5" />
        Add a quote or thought
      </button>
      {passages.length > 0 && (
        <ul aria-label="Quotes and thoughts" className="mt-2 divide-y divide-line">
          {[...passages].sort(comparePassages).map((passage) => {
            const name = `${describePassage(passage)}: ${excerpt(passage.text)}`;
            return (
              <li key={passage.id} className="pt-1 pb-4">
                <div className="flex items-center gap-1">
                  <p className="min-w-0 flex-1 text-sm text-muted">{describePassage(passage)}</p>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Edit ${name}`}
                    onClick={() => open({ kind: "passage", bookId, passage })}
                  >
                    <EditIcon className="size-5" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Delete ${name}`}
                    onClick={() => void remove(passage)}
                  >
                    <DeleteIcon className="size-5" />
                  </button>
                </div>
                <PassageText passage={passage} />
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** A quote is ruled off down its side, as in a book; a thought is plain text. */
export function PassageText({ passage }: { passage: Passage }) {
  return passage.kind === "quote" ? (
    <blockquote className="border-l-2 border-control pl-3 whitespace-pre-line">{passage.text}</blockquote>
  ) : (
    <p className="whitespace-pre-line">{passage.text}</p>
  );
}
