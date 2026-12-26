import { useState } from "react";
import { Link, Navigate } from "react-router";
import { countPassages, describePassage, searchPassages } from "../domain/passages";
import { useAppData } from "../ui/AppData";
import { Field, TextInput } from "../ui/fields";
import { Page } from "../ui/Page";
import { PassageText } from "../ui/PassageList";

export function PassagesScreen() {
  const { books, passages, settings } = useAppData();
  const [query, setQuery] = useState("");
  if (!settings.showPassages) return <Navigate to="/library" replace />;
  const found = searchPassages(passages, books, query);

  return (
    <Page title="Quotes and thoughts" back={{ to: "/library", label: "Back to library" }}>
      {passages.length === 0 ? (
        <p className="text-muted">
          Nothing here yet. Open a book from your library to add a quote or thought to it.
        </p>
      ) : (
        <div className="space-y-4">
          <Field label="Search by text, title or author">
            {(props) => <TextInput {...props} type="search" value={query} onChange={setQuery} />}
          </Field>
          <p role="status" className={query.trim() ? "text-muted" : "sr-only"}>
            {query.trim() &&
              (found.length === 0
                ? "No quotes or thoughts match your search."
                : `${countPassages(found.length)} found.`)}
          </p>
          <ul className="divide-y divide-line">
            {found.map(({ passage, book }) => (
              <li key={passage.id} className="space-y-1 pt-2 pb-4">
                <Link
                  to={`/books/${book.id}`}
                  className="inline-flex min-h-11 min-w-11 items-center font-medium underline-offset-4 hover:underline"
                >
                  {book.title}
                </Link>
                <p className="text-sm text-muted">{describePassage(passage)}</p>
                <PassageText passage={passage} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </Page>
  );
}
