import { useState, type FormEvent } from "react";
import { addChallenge, deleteChallenge, updateChallenge } from "../db/actions";
import { matchesSearch, sortByRecentlyRead, STATUS_LABELS } from "../domain/books";
import { count, parseWholeNumber } from "../domain/text";
import type { Challenge } from "../domain/types";
import { useAppData } from "./AppData";
import { Field, FormError, NumberInput, TextInput } from "./fields";
import { Sheet } from "./Sheet";
import { useSheets } from "./sheetContext";
import { useToast } from "./Toast";
import { useSave } from "./useSave";

const SEARCH_FROM = 8;

/** Adds a challenge, or edits one and the books that count towards it. */
export function ChallengeSheet({ challenge }: { challenge?: Challenge }) {
  const { books, sessionsByBook } = useAppData();
  const { close } = useSheets();
  const toast = useToast();
  const { saving, error, run } = useSave();
  const before = {
    title: challenge?.title ?? "",
    target: challenge ? String(challenge.target) : "",
    bookIds: challenge?.bookIds ?? [],
  };
  const [title, setTitle] = useState(before.title);
  const [target, setTarget] = useState(before.target);
  const [bookIds, setBookIds] = useState<readonly string[]>(before.bookIds);
  const [query, setQuery] = useState("");
  const dirty =
    title !== before.title ||
    target !== before.target ||
    bookIds.length !== before.bookIds.length ||
    bookIds.some((id) => !before.bookIds.includes(id));

  // Books that were already chosen come first, and don't move as others are ticked.
  const choices = sortByRecentlyRead(books, sessionsByBook)
    .sort((a, b) => Number(before.bookIds.includes(b.id)) - Number(before.bookIds.includes(a.id)))
    .filter((book) => matchesSearch(book, query));

  function toggle(id: string, chosen: boolean) {
    setBookIds(chosen ? [...bookIds, id] : bookIds.filter((other) => other !== id));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (challenge && !dirty) {
      close();
      return;
    }
    const details = { title, target: parseWholeNumber(target), bookIds };
    const done = await run(() =>
      challenge ? updateChallenge(challenge.id, details) : addChallenge(details),
    );
    if (!done) return;
    close();
    toast({ message: `Challenge ${challenge ? "updated" : "added"}.`, undo: done.undo });
  }

  async function remove({ id }: Challenge) {
    const done = await run(() => deleteChallenge(id));
    if (!done) return;
    close();
    toast({ message: "Challenge deleted. Your books are still here.", undo: done.undo });
  }

  return (
    <Sheet title={challenge ? "Edit challenge" : "Add a challenge"} onClose={close} dirty={dirty}>
      <form noValidate className="space-y-4" onSubmit={(event) => void submit(event)}>
        <Field label="Name" hint="For example, “Classics in 2027”.">
          {(props) => <TextInput {...props} data-autofocus value={title} onChange={setTitle} />}
        </Field>
        <Field label="Books to finish">
          {(props) => <NumberInput {...props} value={target} onChange={setTarget} />}
        </Field>
        {books.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="font-medium">Books that count</legend>
            <p className="text-sm text-muted">
              {count(bookIds.length, "book")} chosen. Each one counts once it’s finished, and you can add
              more later.
            </p>
            {books.length >= SEARCH_FROM && (
              <TextInput type="search" aria-label="Find a book" placeholder="Find a book" value={query} onChange={setQuery} />
            )}
            {choices.length === 0 ? (
              <p className="text-muted">No books match your search.</p>
            ) : (
              <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line bg-surface">
                {choices.map((book) => (
                  <li key={book.id}>
                    <label className="flex min-h-11 items-center gap-3 px-3 py-2">
                      <input
                        type="checkbox"
                        className="size-5 shrink-0 accent-accent"
                        checked={bookIds.includes(book.id)}
                        onChange={(event) => toggle(book.id, event.target.checked)}
                      />
                      <span className="min-w-0">
                        {book.title}
                        <span className="block text-sm text-muted">{STATUS_LABELS[book.status]}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>
        )}
        <FormError message={error} />
        <button type="submit" className="btn btn-primary w-full" disabled={saving}>
          {challenge ? "Save changes" : "Save"}
        </button>
        {challenge && (
          <button
            type="button"
            className="btn w-full text-danger underline-offset-4 hover:underline"
            disabled={saving}
            onClick={() => void remove(challenge)}
          >
            Delete challenge
          </button>
        )}
      </form>
    </Sheet>
  );
}
