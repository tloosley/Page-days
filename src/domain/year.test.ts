import { describe, expect, it, test } from "vitest";
import { makeBook, makeSession } from "../test/factories";
import { addDays, weekdayIndex } from "./dates";
import { buildYearGrid, pagesByMonth, parseYear, periodOf, summarise, yearRange } from "./year";

const TODAY = "2026-07-15"; // a Wednesday
const finished = (finishedOn: string, fields = {}) => makeBook({ status: "finished", finishedOn, ...fields });

describe("the range of years", () => {
  it("starts at the earliest entry or finished book", () => {
    expect(yearRange([], [], TODAY)).toEqual({ first: 2026, last: 2026 });
    expect(yearRange([], [makeSession("2024-12-31", 1)], TODAY).first).toBe(2024);
    expect(yearRange([finished("2019-01-01")], [makeSession("2024-12-31", 1)], TODAY).first).toBe(2019);
  });

  it("ignores books that are no longer finished, and anything after today", () => {
    const reopened = makeBook({ status: "reading", finishedOn: "2019-01-01" });
    expect(yearRange([reopened], [makeSession("2027-01-01", 1)], TODAY)).toEqual({ first: 2026, last: 2026 });
  });

  test.each([
    ["2024", 2024],
    ["2026", 2026],
    ["2023", null],
    ["2027", null],
    ["02025", null],
    ["2025.0", null],
    [" 2025", null],
    ["last", null],
    ["", null],
    [undefined, null],
  ])("reads %j as %j", (text, year) => {
    expect(parseYear(text, { first: 2024, last: 2026 })).toBe(year);
  });
});

describe("periods", () => {
  test.each([
    [2025, null, "2025-01-01", "2025-12-31"],
    [2025, 1, "2025-01-01", "2025-01-31"],
    [2025, 2, "2025-02-01", "2025-02-28"],
    [2024, 2, "2024-02-01", "2024-02-29"],
    [2025, 4, "2025-04-01", "2025-04-30"],
    [2025, 12, "2025-12-01", "2025-12-31"],
    [2026, null, "2026-01-01", TODAY],
    [2026, 6, "2026-06-01", "2026-06-30"],
    [2026, 7, "2026-07-01", TODAY],
  ])("%i, month %j, runs from %s to %s", (year, month, from, to) => {
    expect(periodOf(year, month, TODAY)).toEqual({ from, to });
  });
});

describe("a period's summary", () => {
  const sessions = [
    makeSession("2024-12-30", 1),
    makeSession("2024-12-31", 100),
    makeSession("2025-01-01", 10),
    makeSession("2025-01-01", 5),
    makeSession("2025-01-02", 15),
    makeSession("2025-01-31", 1),
    makeSession("2025-02-01", 2),
    makeSession("2025-02-02", 3),
    makeSession("2025-12-31", 7),
    makeSession("2026-01-01", 200),
  ];
  const summary = (month: number | null, books = [makeBook()]) =>
    summarise(books, sessions, periodOf(2025, month, TODAY));

  it("counts 1 January and 31 December but not the days either side", () => {
    expect(summary(null)).toMatchObject({ pages: 43, daysRead: 6 });
  });

  it("cuts streaks at the edges of the year", () => {
    expect(summary(null).longestStreak).toBe(3); // 31 January to 2 February
    const days = Array.from({ length: 10 }, (_, index) => makeSession(addDays("2024-12-25", index), 1));
    expect(summarise([], days, periodOf(2024, null, TODAY)).longestStreak).toBe(7);
    expect(summarise([], days, periodOf(2025, null, TODAY)).longestStreak).toBe(3);
  });

  it("narrows to a month", () => {
    expect(summary(1)).toMatchObject({ pages: 31, daysRead: 3, longestStreak: 2 });
    expect(summary(2)).toMatchObject({ pages: 5, daysRead: 2, longestStreak: 2 });
    expect(summary(3)).toMatchObject({ pages: 0, daysRead: 0, longestStreak: 0, busiest: null });
  });

  it("finds the busiest day, or the first of them", () => {
    expect(summary(null).busiest).toEqual({ date: "2025-01-01", pages: 15 });
  });

  it("lists books in the order finished, with 31 December and 1 January in their own years", () => {
    const first = finished("2025-01-01");
    const last = finished("2025-12-31");
    const sameDayLater = finished("2025-01-01", { createdAt: "2026-02-01T09:00:00.000Z" });
    const books = [
      last,
      sameDayLater,
      finished("2024-12-31"),
      first,
      finished("2026-01-01"),
      makeBook({ status: "reading", finishedOn: "2025-05-01" }),
    ];
    expect(summary(null, books).finished).toEqual([first, sameDayLater, last]);
    expect(summary(12, books).finished).toEqual([last]);
    expect(summary(6, books).finished).toEqual([]);
  });

  it("notices finished books with no entries, in that period only", () => {
    const logged = finished("2025-03-01", { id: "book" });
    expect(summary(null, [logged]).hasUnlogged).toBe(false);
    expect(summary(null, [logged, finished("2025-04-01")]).hasUnlogged).toBe(true);
    expect(summary(3, [logged, finished("2025-04-01")]).hasUnlogged).toBe(false);
  });

  it("stops at today in the current year", () => {
    const now = [makeSession(TODAY, 8), makeSession(addDays(TODAY, 1), 50)];
    const books = [finished(TODAY), finished(addDays(TODAY, 1))];
    expect(summarise(books, now, periodOf(2026, null, TODAY))).toMatchObject({
      pages: 8,
      daysRead: 1,
      finished: [books[0]],
    });
    expect(pagesByMonth(now, 2026, TODAY)).toEqual([0, 0, 0, 0, 0, 0, 8]);
  });

  it("gives all 12 months of a past year", () => {
    expect(pagesByMonth(sessions, 2025, TODAY)).toEqual([31, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7]);
  });
});

describe("a year's grid", () => {
  it("covers a whole past year and leaves room above 1 January", () => {
    const { days, offset, labels } = buildYearGrid(2025, TODAY);
    expect([days[0], days.at(-1), days.length]).toEqual(["2025-01-01", "2025-12-31", 365]);
    expect(offset).toBe(2); // a Wednesday
    expect(labels).toHaveLength(12);
  });

  it("includes 29 February in a leap year", () => {
    const { days } = buildYearGrid(2024, TODAY);
    expect(days).toHaveLength(366);
    expect(days).toContain("2024-02-29");
  });

  it("puts each month's label above the week with its first day", () => {
    const { days, offset, labels } = buildYearGrid(2024, TODAY);
    labels.forEach(({ week }, index) => {
      const at = days.indexOf(`2024-${String(index + 1).padStart(2, "0")}-01`) + offset;
      expect(week).toBe(Math.floor(at / 7));
      expect(at % 7).toBe(weekdayIndex(days[at - offset] ?? ""));
    });
  });

  it("stops at today in the current year", () => {
    const { days, labels } = buildYearGrid(2026, TODAY);
    expect(days.at(-1)).toBe(TODAY);
    expect(labels.at(-1)?.text).toBe("Jul");
    expect(buildYearGrid(2026, "2026-01-01").days).toEqual(["2026-01-01"]);
  });
});
