import { useState } from "react";
import { countWords } from "../domain/words";
import { formatNumber } from "../domain/text";
import type { Word } from "../domain/types";
import { Sheet } from "./Sheet";

/** Screen readers read out each word and meaning as it takes focus. */
const focusOnMount = (element: HTMLElement | null) => element?.focus();

/** Shows each word, then its meaning. Words the reader didn't know come round again. */
export function WordTest({ words, onClose }: { words: readonly Word[]; onClose: () => void }) {
  const [queue, setQueue] = useState(words);
  const [missed, setMissed] = useState<ReadonlySet<string>>(new Set());
  const [turn, setTurn] = useState(0);
  const [shown, setShown] = useState(false);
  const [current, ...rest] = queue;

  function answer(word: Word, knew: boolean) {
    setQueue(knew ? rest : [...rest, word]);
    if (!knew) setMissed(new Set(missed).add(word.id));
    setTurn(turn + 1);
    setShown(false);
  }

  return (
    <Sheet title="Test yourself" onClose={onClose}>
      {current ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">{countWords(queue.length)} to go</p>
          <div className="card min-h-40 py-6 text-center">
            <p key={turn} ref={focusOnMount} tabIndex={-1} className="text-2xl font-semibold outline-none">
              {current.word}
            </p>
            {shown && (
              <p ref={focusOnMount} tabIndex={-1} className="mt-3 whitespace-pre-line outline-none">
                {current.meaning}
              </p>
            )}
          </div>
          {shown ? (
            <div className="flex gap-3">
              <button
                type="button"
                className="btn btn-secondary flex-1"
                onClick={() => answer(current, false)}
              >
                Not yet
              </button>
              <button type="button" className="btn btn-primary flex-1" onClick={() => answer(current, true)}>
                I knew it
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-primary w-full" onClick={() => setShown(true)}>
              Show meaning
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <p ref={focusOnMount} tabIndex={-1} className="outline-none">
            You knew {formatNumber(words.length - missed.size)} of {countWords(words.length)} first time.
          </p>
          <button type="button" className="btn btn-primary w-full" onClick={onClose}>
            Done
          </button>
        </div>
      )}
    </Sheet>
  );
}
