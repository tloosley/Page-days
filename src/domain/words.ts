import { matchesText } from "./books";
import { count } from "./text";
import type { Book, Word } from "./types";

const { compare } = new Intl.Collator("en-GB", { sensitivity: "base" });

export function countWords(total: number): string {
  return count(total, "word");
}

/** Alphabetical, with the older one first when a word was saved twice. */
export function compareWords(a: Word, b: Word): number {
  return compare(a.word, b.word) || a.createdAt.localeCompare(b.createdAt);
}

/** Words that contain every part of the query, or whose meaning, title or author does. */
export function searchWords(words: readonly Word[], books: readonly Book[], query: string): Word[] {
  const byId = new Map(books.map((book) => [book.id, book]));
  return words
    .filter((word) => {
      const book = byId.get(word.bookId);
      return matchesText(`${word.word} ${word.meaning ?? ""} ${book?.title ?? ""} ${book?.author ?? ""}`, query);
    })
    .sort(compareWords);
}

/** The words that can be tested, which are those with a meaning, in a random order. */
export function shuffledForTest(words: readonly Word[], random: () => number = Math.random): Word[] {
  return words
    .filter((word) => word.meaning)
    .map((word) => ({ word, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ word }) => word);
}
