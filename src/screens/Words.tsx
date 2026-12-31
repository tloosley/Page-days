import { useState } from "react";
import { countWords, searchWords, shuffledForTest } from "../domain/words";
import type { Word } from "../domain/types";
import { useAppData } from "../ui/AppData";
import { Field, TextInput } from "../ui/fields";
import { Page } from "../ui/Page";
import { WordList } from "../ui/WordList";
import { WordTest } from "../ui/WordTest";

export function WordsScreen() {
  const { books, words } = useAppData();
  const [query, setQuery] = useState("");
  const [test, setTest] = useState<Word[] | null>(null);
  const found = searchWords(words, books, query);
  const canTest = words.some((word) => word.meaning);

  return (
    <Page title="New words" back={{ to: "/library", label: "Back to library" }}>
      {words.length === 0 ? (
        <p className="text-muted">
          Nothing here yet. Open a book from your library to add a word you came across in it.
        </p>
      ) : (
        <div className="space-y-4">
          {canTest ? (
            <button
              type="button"
              className="btn btn-primary w-full"
              onClick={() => setTest(shuffledForTest(words))}
            >
              Test yourself
            </button>
          ) : (
            <p className="text-muted">Add a meaning to a word to test yourself on it.</p>
          )}
          <Field label="Search by word, meaning, title or author">
            {(props) => <TextInput {...props} type="search" value={query} onChange={setQuery} />}
          </Field>
          <p role="status" className={query.trim() ? "text-muted" : "sr-only"}>
            {query.trim() &&
              (found.length === 0 ? "No words match your search." : `${countWords(found.length)} found.`)}
          </p>
          {found.length > 0 && <WordList words={found} books={books} />}
        </div>
      )}
      {test && <WordTest words={test} onClose={() => setTest(null)} />}
    </Page>
  );
}
