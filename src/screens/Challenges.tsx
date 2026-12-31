import { Link } from "react-router";
import { STATUS_LABELS } from "../domain/books";
import { challengeProgress } from "../domain/challenges";
import { formatDate } from "../domain/dates";
import { count, formatNumber } from "../domain/text";
import type { Challenge } from "../domain/types";
import { useAppData } from "../ui/AppData";
import { Bar } from "../ui/bookParts";
import { EditIcon, PlusIcon, TickIcon } from "../ui/icons";
import { Page } from "../ui/Page";
import { useSheets } from "../ui/sheetContext";

export function ChallengesScreen() {
  const { challenges } = useAppData();
  const { open } = useSheets();
  const newestFirst = [...challenges].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <Page title="Challenges" back={{ to: "/stats", label: "Back to stats" }}>
      <div className="space-y-4">
        <button type="button" className="btn btn-primary w-full" onClick={() => open({ kind: "challenge" })}>
          <PlusIcon className="size-5" />
          Add a challenge
        </button>
        {challenges.length === 0 && (
          <p className="text-muted">
            Set yourself a number of books of any kind, such as three classics, and tick them off as you
            finish them.
          </p>
        )}
        {newestFirst.map((challenge) => (
          <ChallengeCard key={challenge.id} challenge={challenge} />
        ))}
      </div>
    </Page>
  );
}

function ChallengeCard({ challenge }: { challenge: Challenge }) {
  const { books } = useAppData();
  const { open } = useSheets();
  const progress = challengeProgress(challenge, books);
  const titleId = `challenge-${challenge.id}`;
  return (
    <section aria-labelledby={titleId} className="card space-y-2 pt-2">
      <div className="flex items-center gap-2">
        <h2 id={titleId} className="min-w-0 flex-1 font-semibold">
          {challenge.title}
        </h2>
        <button
          type="button"
          className="icon-btn -mr-2"
          aria-label={`Edit ${challenge.title}`}
          onClick={() => open({ kind: "challenge", challenge })}
        >
          <EditIcon className="size-5" />
        </button>
      </div>
      <p>
        {formatNumber(progress.done)} of {count(challenge.target, "book")} finished
        {progress.isComplete && <strong className="font-semibold text-accent"> · Complete</strong>}
      </p>
      <Bar value={progress.done} max={challenge.target} label={`Books finished for ${challenge.title}`} />
      {progress.books.length > 0 && (
        <ul>
          {progress.books.map((book) => (
            <li key={book.id}>
              <Link
                to={`/books/${book.id}`}
                className="flex min-h-11 items-center gap-2 py-1.5 underline-offset-4 hover:underline"
              >
                <span className="inline-flex size-5 shrink-0 text-accent">
                  {book.status === "finished" && <TickIcon className="size-5" />}
                </span>
                <span className="min-w-0 flex-1">
                  {book.title}
                  <span className="block text-sm text-muted">
                    {book.status === "finished" && book.finishedOn
                      ? `Finished ${formatDate(book.finishedOn)}`
                      : STATUS_LABELS[book.status]}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
