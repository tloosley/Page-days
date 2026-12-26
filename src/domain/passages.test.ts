import { describe, expect, it } from "vitest";
import { makeBook, makePassage } from "../test/factories";
import {
  checkPassagePage,
  comparePassages,
  countPassages,
  describePassage,
  excerpt,
  searchPassages,
} from "./passages";

describe("passages", () => {
  it("sorts by page, then age, with items that have no page last", () => {
    const loose = makePassage({ createdAt: "2026-01-01T09:00:00.000Z" });
    const later = makePassage({ page: 9, createdAt: "2026-01-03T09:00:00.000Z" });
    const earlier = makePassage({ page: 9, createdAt: "2026-01-02T09:00:00.000Z" });
    const first = makePassage({ page: 0, createdAt: "2026-01-04T09:00:00.000Z" });
    const alsoLoose = makePassage({ createdAt: "2026-01-02T09:00:00.000Z" });
    expect([alsoLoose, later, loose, earlier, first].sort(comparePassages)).toEqual([
      first, earlier, later, loose, alsoLoose,
    ]);
  });

  it("describes and counts them in words", () => {
    expect(describePassage(makePassage({ page: 1200 }))).toBe("Quote · page 1,200");
    expect(describePassage(makePassage({ page: 0 }))).toBe("Quote · page 0");
    expect(describePassage(makePassage({ kind: "thought" }))).toBe("Thought");
    expect(countPassages(1)).toBe("1 quote or thought");
    expect(countPassages(2)).toBe("2 quotes and thoughts");
    expect(excerpt(" One\n two ")).toBe("One two");
    expect(excerpt("a".repeat(41))).toBe(`${"a".repeat(40)}…`);
  });

  it("checks the page against the book, but allows one it already had", () => {
    const book = { totalPages: 50 };
    expect(checkPassagePage(book, undefined)).toEqual({ ok: true, value: undefined });
    expect(checkPassagePage(book, 0).ok).toBe(true);
    expect(checkPassagePage(book, 50).ok).toBe(true);
    expect(checkPassagePage(book, null).ok).toBe(false);
    expect(checkPassagePage(book, 51)).toEqual({ ok: false, error: "This book’s last page is 50." });
    expect(checkPassagePage(book, 60, 60).ok).toBe(true);
    expect(checkPassagePage(book, 61, 60).ok).toBe(false);
  });

  it("searches text, titles and authors without accents or case, newest first", () => {
    const hugo = makeBook({ title: "Les Misérables", author: "Victor Hugo" });
    const emma = makeBook({ title: "Emma" });
    const old = makePassage({ bookId: hugo.id, text: "Don’t\nforget the café" });
    const recent = makePassage({ bookId: hugo.id, text: "Candles", createdAt: "2026-02-01T09:00:00.000Z" });
    const other = makePassage({ bookId: emma.id, text: "Badly done" });
    const orphan = makePassage({ bookId: "gone" });
    const search = (query: string) =>
      searchPassages([old, recent, other, orphan], [hugo, emma], query).map(({ passage }) => passage);
    expect(search("miserables")).toEqual([recent, old]);
    expect(search("HUGO candles")).toEqual([recent]);
    expect(search("don't CAFE")).toEqual([old]);
    expect(search("austen")).toEqual([]);
    expect(search(" ")).toHaveLength(3);
  });
});
