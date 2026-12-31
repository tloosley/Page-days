import { expect, it } from "vitest";
import { makeBook, makeChallenge, makeSession, makeWord } from "../test/factories";
import { challengeProgress } from "./challenges";
import { searchWords, shuffledForTest } from "./words";
import { compareYears } from "./year";

it("finds words by word, meaning and book, in alphabetical order", () => {
  const books = [makeBook({ id: "emma", title: "Emma" }), makeBook({ id: "dune", title: "Dune" })];
  const words = [
    makeWord({ word: "Zeal", meaning: "keenness", bookId: "emma" }),
    makeWord({ word: "éclat", meaning: "brilliance", bookId: "emma" }),
    makeWord({ word: "gom jabbar", meaning: undefined, bookId: "dune" }),
  ];
  const find = (query: string) => searchWords(words, books, query).map(({ word }) => word);
  expect(find("")).toEqual(["éclat", "gom jabbar", "Zeal"]);
  expect(find("keen")).toEqual(["Zeal"]);
  expect(find("emma")).toEqual(["éclat", "Zeal"]);
  expect(find("nothing")).toEqual([]);
});

it("tests only words with a meaning, in the order drawn", () => {
  const words = ["a", "b", "c"].map((word) => makeWord({ word }));
  const draws = [0.9, 0.1, 0.5];
  const shuffled = shuffledForTest([...words, makeWord({ meaning: undefined })], () => draws.shift() ?? 0);
  expect(shuffled.map(({ word }) => word)).toEqual(["b", "c", "a"]);
});

it("counts a challenge's finished books only, and puts them first", () => {
  const books = [
    makeBook({ id: "reading", title: "A" }),
    makeBook({ id: "late", status: "finished", finishedOn: "2026-03-01" }),
    makeBook({ id: "early", status: "finished", finishedOn: "2026-01-01" }),
    makeBook({ id: "not chosen", status: "finished", finishedOn: "2026-01-01" }),
  ];
  const progress = (target: number) =>
    challengeProgress(makeChallenge({ target, bookIds: ["reading", "late", "early"] }), books);
  expect(progress(3)).toMatchObject({ done: 2, isComplete: false });
  expect(progress(3).books.map(({ id }) => id)).toEqual(["early", "late", "reading"]);
  expect(progress(2).isComplete).toBe(true);
});

it("compares years up to the same day while one is unfinished", () => {
  const sessions = [
    makeSession("2025-02-01", 10),
    makeSession("2025-07-15", 20),
    makeSession("2025-07-16", 40),
    makeSession("2026-07-15", 5),
  ];
  const [before, now] = compareYears([], sessions, [2025, 2026], "2026-07-15");
  expect(before).toMatchObject({ pagesByNow: 30, summary: { pages: 70, daysRead: 3, longestStreak: 2 } });
  expect(now).toMatchObject({ pagesByNow: 5, summary: { pages: 5 } });
  expect(before.months).toHaveLength(12);
  expect(now.months).toHaveLength(7);
  expect(compareYears([], sessions, [2024, 2025], "2026-07-15")[0].pagesByNow).toBeNull();
  expect(compareYears([], sessions, [2025, 2026], "2026-12-31")[0].pagesByNow).toBeNull();
});
