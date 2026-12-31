import type { Book, Challenge } from "./types";

export interface ChallengeProgress {
  books: Book[];
  /** How many of them are finished. */
  done: number;
  isComplete: boolean;
}

export function challengeProgress(
  { bookIds, target }: Pick<Challenge, "bookIds" | "target">,
  books: readonly Book[],
): ChallengeProgress {
  const chosen = new Set(bookIds);
  const included = books
    .filter((book) => chosen.has(book.id))
    // Finished ones first, in the order they were finished.
    .sort(
      (a, b) =>
        Number(b.status === "finished") - Number(a.status === "finished") ||
        (a.finishedOn ?? "").localeCompare(b.finishedOn ?? "") ||
        a.title.localeCompare(b.title),
    );
  const done = included.filter((book) => book.status === "finished").length;
  return { books: included, done, isComplete: done >= target };
}
