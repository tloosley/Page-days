import { describe, expect, it, test } from "vitest";
import { makeBook, makeSession } from "../test/factories";
import { isBackupDue } from "./backup";
import { BOOK_COLOURS, bookToLog, describeRating, groupByStatus, matchesSearch, sessionsByBook } from "./books";
import {
  addDays,
  daysBetween,
  formatDate,
  formatRecentDate,
  isLocalDate,
  isSmallHours,
  startOfWeek,
  toLocalDate,
  weekdayIndex,
} from "./dates";
import { bookGoalFor, goalOn, levelFor, planBookGoalChange, planGoalChange } from "./goals";
import { buildGrid } from "./grid";
import {
  afterLogging,
  afterEntryChanged,
  checkEntryDate,
  checkPageRange,
  checkPages,
  currentPage,
  pageOn,
  pagesFromNowOnPage,
  pagesReached,
  planEntry,
} from "./progress";
import {
  computeStats,
  currentStreak,
  estimateFinish,
  lastDayRead,
  longestStreak,
  pagesByDate,
  readingRhythm,
} from "./reading";
import { DEFAULT_SETTINGS, type Goal } from "./types";

const TODAY = "2026-07-15"; // a Wednesday

describe("levels", () => {
  test.each([
    [0, 0],
    [1, 1],
    [9, 1],
    [10, 2],
    [19, 2],
    [20, 3],
    [39, 3],
    [40, 4],
  ])("%i pages against a goal of 20 is level %i", (pages, level) => {
    expect(levelFor(pages, 20)).toBe(level);
  });

  it("uses exact halves for odd goals", () => {
    expect(levelFor(7, 15)).toBe(1);
    expect(levelFor(8, 15)).toBe(2);
    expect(levelFor(1, 1)).toBe(3);
  });
});

describe("goal history", () => {
  const yesterday = addDays(TODAY, -1);

  function change(goals: Goal[], pagesPerDay: number, earliest?: string): Goal[] {
    const saved = new Map(goals.map((goal) => [goal.effectiveFrom, goal]));
    for (const goal of planGoalChange(goals, pagesPerDay, TODAY, earliest)) {
      saved.set(goal.effectiveFrom, goal);
    }
    return [...saved.values()];
  }

  it("keeps yesterday's level when the goal changes today", () => {
    const goals = change([{ effectiveFrom: "2026-01-01", pagesPerDay: 20 }], 40, yesterday);
    expect(levelFor(20, goalOn(goals, yesterday))).toBe(3);
    expect(levelFor(20, goalOn(goals, TODAY))).toBe(2);
  });

  it("keeps earlier levels even when the first goal was also set today", () => {
    const goals = change([{ effectiveFrom: TODAY, pagesPerDay: 20 }], 40, yesterday);
    expect(levelFor(20, goalOn(goals, yesterday))).toBe(3);
    expect(goalOn(goals, TODAY)).toBe(40);
    expect(goalOn(change(goals, 50, yesterday), yesterday)).toBe(20);
  });

  it("uses the first goal for days before it", () => {
    const goals = [
      { effectiveFrom: "2026-07-10", pagesPerDay: 30 },
      { effectiveFrom: "2026-07-01", pagesPerDay: 10 },
    ];
    expect(goalOn(goals, "2026-06-01")).toBe(10);
    expect(goalOn(goals, "2026-07-09")).toBe(10);
    expect(goalOn(goals, "2026-07-10")).toBe(30);
  });
});

describe("streaks", () => {
  const streak = (...entries: [daysAgo: number, pages: number][]) =>
    currentStreak(pagesByDate(entries.map(([ago, pages]) => makeSession(addDays(TODAY, -ago), pages))), TODAY);

  it("counts each of the last 3 days including today", () => {
    expect(streak([0, 1], [1, 5], [2, 50])).toBe(3);
  });
  it("counts to yesterday when today is empty", () => {
    expect(streak([1, 1], [2, 5], [3, 50])).toBe(3);
  });
  it("is 0 when today and yesterday are empty", () => {
    expect(streak([2, 5], [3, 5])).toBe(0);
  });
  it("counts two entries on one day once", () => {
    expect(streak([0, 5], [0, 7])).toBe(1);
  });
  it("finds the longest streak", () => {
    const dates = ["2026-03-01", "2026-03-02", "2026-03-03", "2026-03-03", "2026-05-01", "2026-05-02"];
    expect(longestStreak(pagesByDate(dates.map((date) => makeSession(date, 1))), TODAY)).toBe(3);
    expect(longestStreak(new Map(), TODAY)).toBe(0);
  });
});

describe("reading rhythm", () => {
  const rhythm = (...daysAgo: number[]) => {
    const totals = pagesByDate(daysAgo.map((ago) => makeSession(addDays(TODAY, -ago), 5)));
    return readingRhythm(totals, addDays(TODAY, -Math.max(...daysAgo)), TODAY);
  };

  it("counts days read in the last 28", () => {
    expect(rhythm(0, 1, 3, 27, 28, 60)).toEqual({ daysRead: 4, days: 28 });
  });
  it("does not count today against the reader until it has pages", () => {
    expect(rhythm(1, 2, 3)).toEqual({ daysRead: 3, days: 3 });
    expect(rhythm(1, 28)).toEqual({ daysRead: 2, days: 28 });
  });
  it("starts from the first entry and waits for three days", () => {
    expect(rhythm(0, 4)).toEqual({ daysRead: 2, days: 5 });
    expect(rhythm(0, 1)).toBeNull();
    expect(readingRhythm(new Map(), undefined, TODAY)).toBeNull();
  });
  it("says nothing after a long gap", () => {
    expect(rhythm(40, 41)).toBeNull();
    expect(lastDayRead(pagesByDate([makeSession("2026-06-01", 1), makeSession("2026-05-01", 1)]), TODAY)).toBe("2026-06-01");
  });
});

describe("progress", () => {
  const book = makeBook({ startPage: 10, totalPages: 100 });
  const sessions = [makeSession(TODAY, 20), makeSession(TODAY, 15)];

  it("adds entries to the starting page", () => {
    expect(currentPage(book, sessions)).toBe(45);
    expect(currentPage(book, sessions.slice(0, 1))).toBe(30);
  });

  it("turns 'now on page 60' into 15 pages from page 45", () => {
    expect(pagesFromNowOnPage(book, 45, 60)).toEqual({ ok: true, value: 15 });
  });

  it("rejects a page that is not after the current one", () => {
    expect(pagesFromNowOnPage(book, 45, 45).ok).toBe(false);
    expect(pagesFromNowOnPage(book, 45, 12).ok).toBe(false);
    expect(pagesFromNowOnPage(book, 45, null).ok).toBe(false);
  });

  it("rejects entries beyond the last page", () => {
    expect(pagesFromNowOnPage(book, 45, 101).ok).toBe(false);
    expect(checkPages(book, 45, 56).ok).toBe(false);
    expect(checkPages(book, 45, 55)).toEqual({ ok: true, value: 55 });
    expect(checkPages(book, 100, 1).ok).toBe(false);
    expect(checkPages(book, 45, 0).ok).toBe(false);
  });

  it("rejects page ranges that would not fit the entries, and says why", () => {
    expect(checkPageRange(100, 10, 35)).toEqual({});
    expect(checkPageRange(44, 10, 35).totalPages).toContain("reaches page 45");
    expect(checkPageRange(100, 66, 35).totalPages).toContain("reaches page 101");
    expect(checkPageRange(10, 10, 0).startPage).toBeDefined();
    expect(checkPageRange(0, 0, 0).totalPages).toBeDefined();
  });

  it("rejects future, impossible and absurdly old dates", () => {
    expect(checkEntryDate(TODAY, TODAY).ok).toBe(true);
    expect(checkEntryDate(addDays(TODAY, 1), TODAY).ok).toBe(false);
    expect(checkEntryDate("", TODAY).ok).toBe(false);
    expect(checkEntryDate("1026-07-15", TODAY).ok).toBe(false);
  });

  describe("reaching a page on a past date", () => {
    const novel = makeBook({ startPage: 10, totalPages: 200 });
    const first = makeSession("2026-07-01", 30); // to page 40
    const next = makeSession("2026-07-10", 70); // to page 110
    const last = makeSession("2026-07-14", 5); // to page 115
    const all = [last, first, next];
    const reach = (amount: number | null, date: string, sessions = all) =>
      planEntry(novel, sessions, { mode: "page", amount, date }, TODAY);
    const value = (...args: Parameters<typeof reach>) => {
      const plan = reach(...args);
      if (!plan.ok) throw new Error(plan.error);
      return plan.value;
    };
    const error = (...args: Parameters<typeof reach>) => {
      const plan = reach(...args);
      return plan.ok ? undefined : plan.error;
    };

    it("counts entries on or before the day", () => {
      expect(pageOn(novel, all, "2026-06-30")).toBe(10);
      expect(pageOn(novel, all, "2026-07-01")).toBe(40);
      expect(pageOn(novel, all, "2026-07-13")).toBe(110);
    });

    it("counts from the page reached that day when there is nothing later", () => {
      expect(value(130, "2026-07-14")).toEqual({ pages: 15, from: 115 });
      expect(error(201, "2026-07-14")).toBe("This book’s last page is 200.");
      expect(error(null, "2026-07-14")).toBe("Enter a page number.");
    });

    it("moves the pages out of the next entry only", () => {
      expect(value(70, "2026-07-05")).toEqual({ pages: 30, from: 40, moved: { session: next, left: 40 } });
      expect(value(41, "2026-07-01").moved).toEqual({ session: next, left: 69 });
      expect(value(20, "2026-06-01")).toEqual({ pages: 10, from: 10, moved: { session: first, left: 20 } });
    });

    it("leaves the next entry at least 1 page", () => {
      expect(value(109, "2026-07-05").moved?.left).toBe(1);
      const refusal =
        "The highest page you can enter is 109. Your next entry reached page 110 on 10 Jul 2026 and has to keep at least 1 page.";
      expect(error(110, "2026-07-05")).toBe(refusal);
      expect(error(500, "2026-07-05")).toBe(refusal);
      expect(error(41, "2026-07-05", [first, { ...next, pages: 1 }])).toBe(
        "Your next entry reached page 41 on 10 Jul 2026 and is only 1 page, so there are no pages to move from it.",
      );
    });

    it("takes from the first of two entries on the next day", () => {
      const morning = { ...next, id: "morning", pages: 8, createdAt: "2026-01-01T08:00:00.000Z" };
      expect(value(45, "2026-07-05", [next, morning, first]).moved).toEqual({ session: morning, left: 3 });
      expect(error(48, "2026-07-05", [next, morning, first])).toContain("is 47.");
    });

    it("names the page already reached by that day", () => {
      expect(error(40, "2026-07-01")).toBe("Enter a page after 40, the page you had reached by 1 Jul 2026.");
      expect(error(12, "2026-07-12")).toContain("after 110,");
    });

    it("moves pages in a book that is already at its last page", () => {
      const short = { ...novel, totalPages: 115 };
      const plan = planEntry(short, all, { mode: "page", amount: 50, date: "2026-07-05" }, TODAY);
      expect(plan).toMatchObject({ ok: true, value: { pages: 10, moved: { left: 60 } } });
    });

    it("leaves today and 'pages read' as they were", () => {
      const plan = (mode: "page" | "pages", amount: number, date: string) =>
        planEntry(novel, all, { mode, amount, date }, TODAY);
      expect(plan("page", 120, TODAY)).toEqual({ ok: true, value: { pages: 5, from: 115 } });
      expect(plan("page", 115, TODAY)).toEqual({
        ok: false,
        error: "Enter a page after 115, the page you are on now.",
      });
      expect(plan("pages", 85, "2026-07-05")).toEqual({ ok: true, value: { pages: 85, from: 115 } });
      expect(plan("pages", 86, "2026-07-05").ok).toBe(false);
      expect(plan("page", 60, "").ok).toBe(false);
    });
  });

  it("starts or resumes a book when pages are logged", () => {
    expect(afterLogging(makeBook({ status: "want" }), TODAY)).toMatchObject({
      status: "reading",
      startedOn: TODAY,
    });
    expect(
      afterLogging(makeBook({ status: "paused", startedOn: "2026-07-20" }), TODAY),
    ).toMatchObject({ status: "reading", startedOn: TODAY });
    const reading = makeBook({ startedOn: "2026-07-01" });
    expect(afterLogging(reading, TODAY)).toBe(reading);
  });

  describe("after an entry changes", () => {
    const finished = makeBook({
      status: "finished",
      startedOn: "2026-07-01",
      finishedOn: "2026-07-10",
      totalPages: 100,
    });
    const first = makeSession("2026-07-01", 60);
    const last = makeSession("2026-07-10", 40);

    it("reopens a finished book that is no longer complete", () => {
      const shorter = { ...last, pages: 39 };
      expect(afterEntryChanged(finished, last, [first, last], [first, shorter])).toMatchObject({
        status: "reading",
        finishedOn: undefined,
      });
      const noted = { ...last, note: "The end" };
      expect(afterEntryChanged(finished, last, [first, last], [first, noted])).toBe(finished);
    });

    it("keeps a book finished if it was finished before its last page", () => {
      const early = { ...last, pages: 20 };
      for (const pages of [15, 25]) {
        expect(afterEntryChanged(finished, early, [first, early], [first, { ...early, pages }])).toBe(finished);
      }
    });

    it("moves the finish date with a later last entry", () => {
      const later = { ...last, date: "2026-07-12" };
      expect(afterEntryChanged(finished, last, [first, last], [first, later]).finishedOn).toBe("2026-07-12");
    });

    it("takes back a start date that came from a mistyped entry date", () => {
      const wrong = makeSession("2025-07-01", 30);
      const book = makeBook({ startedOn: "2025-07-01" });
      const right = { ...wrong, date: TODAY };
      expect(afterEntryChanged(book, wrong, [wrong], [right]).startedOn).toBe(TODAY);
      expect(afterEntryChanged(book, wrong, [wrong, last], [last]).startedOn).toBe("2026-07-10");
      expect(afterEntryChanged(book, wrong, [wrong], []).startedOn).toBeUndefined();
    });

    it("leaves a start date that the reader set earlier than the first entry", () => {
      const book = makeBook({ startedOn: "2026-06-20" });
      expect(afterEntryChanged(book, first, [first, last], [last])).toBe(book);
      const earlier = { ...first, date: "2026-06-10" };
      expect(afterEntryChanged(book, first, [first], [earlier]).startedOn).toBe("2026-06-10");
    });
  });
});

describe("yearly book goals", () => {
  const goals = [{ fromYear: 2026, books: 24 }];

  it("carries a goal into later years, but not earlier ones", () => {
    expect([2025, 2026, 2027].map((year) => bookGoalFor(goals, year))).toEqual([undefined, 24, 24]);
    expect(bookGoalFor(undefined, 2026)).toBeUndefined();
  });

  it("keeps past years when the goal changes or is cleared", () => {
    const changed = planBookGoalChange(goals, 30, 2027);
    expect([2026, 2027].map((year) => bookGoalFor(changed, year))).toEqual([24, 30]);
    const cleared = planBookGoalChange(changed, undefined, 2027);
    expect([2026, 2027, 2028].map((year) => bookGoalFor(cleared, year))).toEqual([24, undefined, undefined]);
    expect(planBookGoalChange(cleared, 24, 2027)).toEqual(goals);
    expect(planBookGoalChange(goals, undefined, 2026)).toBeUndefined();
  });
});

describe("ratings", () => {
  it("writes halves as fractions", () => {
    expect([1, 4.5, 5].map((rating) => describeRating(rating as 1 | 4.5 | 5))).toEqual([
      "1 out of 5",
      "4½ out of 5",
      "5 out of 5",
    ]);
  });
});

describe("the page after each entry", () => {
  it("counts from the starting page in date order", () => {
    const later = makeSession("2026-07-02", 5);
    const first = makeSession("2026-07-01", 10);
    const pages = pagesReached({ startPage: 100 }, [later, first]);
    expect([first, later].map(({ id }) => pages.get(id))).toEqual([110, 115]);
  });
});

describe("the book offered for logging", () => {
  const read = (title: string, status: "reading" | "paused" | "want", ago: number, pages: number) => {
    const book = makeBook({ title, status, totalPages: 100 });
    return { book, sessions: [makeSession(addDays(TODAY, -ago), pages, { bookId: book.id })] };
  };
  const offered = (...list: ReturnType<typeof read>[]) =>
    bookToLog(list.map(({ book }) => book), new Map(list.map(({ book, sessions }) => [book.id, sessions])))?.title;

  it("skips a book on its last page, and prefers one being read", () => {
    const done = read("Done", "reading", 0, 100);
    const paused = read("Paused", "paused", 1, 10);
    const reading = read("Reading", "reading", 5, 10);
    expect(offered(done, paused, reading)).toBe("Reading");
    expect(offered(done, paused)).toBe("Paused");
    expect(offered(done)).toBe("Done");
    expect(offered()).toBeUndefined();
  });
});

describe("estimated finish", () => {
  const fullWindow = Array.from({ length: 14 }, (_, ago) => makeSession(addDays(TODAY, -ago), 15));

  it("takes 8 days for 120 pages after 210 pages in 14 days", () => {
    const book = makeBook({ totalPages: 330, startedOn: "2026-01-01" });
    expect(estimateFinish(book, fullWindow, TODAY)).toEqual({ daysLeft: 8, date: "2026-07-23" });
  });

  it("ignores pages from before the window", () => {
    const old = makeSession(addDays(TODAY, -14), 100);
    const book = makeBook({ totalPages: 430, startedOn: "2026-01-01" });
    expect(estimateFinish(book, [...fullWindow, old], TODAY)?.daysLeft).toBe(8);
  });

  it("counts days since the start date, including empty ones, for a new book", () => {
    const book = makeBook({ totalPages: 100, startedOn: addDays(TODAY, -3) });
    // 40 pages in 4 days is 10 a day, leaving 60.
    expect(estimateFinish(book, [makeSession(addDays(TODAY, -3), 40)], TODAY)?.daysLeft).toBe(6);
  });

  it("ignores the days before the first entry of a book joined part-way through", () => {
    const book = makeBook({ totalPages: 400, startPage: 200, startedOn: addDays(TODAY, -25) });
    // 30 pages on the first day here, leaving 170.
    expect(estimateFinish(book, [makeSession(TODAY, 30)], TODAY)?.daysLeft).toBe(6);
    const undated = { ...book, startedOn: undefined };
    expect(estimateFinish(undated, [makeSession(TODAY, 30)], TODAY)?.daysLeft).toBe(6);
  });

  it("has no estimate without recent pages", () => {
    const book = makeBook({ startedOn: "2026-01-01" });
    expect(estimateFinish(book, [makeSession("2026-01-01", 40)], TODAY)).toBeNull();
    expect(estimateFinish(makeBook(), [], TODAY)).toBeNull();
  });
});

describe("dates", () => {
  it("runs these tests in UK time", () => {
    expect(new Date("2026-07-01T00:00:00Z").getTimezoneOffset()).toBe(-60);
  });

  it("uses the local date just after midnight in summer time", () => {
    // 00:30 on 1 July in London is still 30 June in UTC.
    expect(toLocalDate(new Date("2026-06-30T23:30:00Z"))).toBe("2026-07-01");
  });

  test.each([
    ["spring", "2026-03-27", ["2026-03-28", "2026-03-29", "2026-03-30", "2026-03-31"]],
    ["autumn", "2026-10-23", ["2026-10-24", "2026-10-25", "2026-10-26", "2026-10-27"]],
  ])("steps through the %s clock change one day at a time", (_, start, expected) => {
    const forwards = [1, 2, 3, 4].map((days) => addDays(start, days));
    expect(forwards).toEqual(expected);
    const last = addDays(start, 4);
    expect([3, 2, 1, 0].map((days) => addDays(last, -days))).toEqual(expected);
    expect(daysBetween(start, last)).toBe(4);
  });

  it("counts midnight to 3:59 as the small hours", () => {
    const at = (hour: number, minute: number) => isSmallHours(new Date(2026, 6, 15, hour, minute));
    expect([at(23, 59), at(0, 0), at(3, 59), at(4, 0)]).toEqual([false, true, true, false]);
  });

  it("handles month, year and leap day boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(isLocalDate("2026-02-29")).toBe(false);
    expect(isLocalDate("2026-13-01")).toBe(false);
    expect(isLocalDate("2026-2-1")).toBe(false);
  });

  it("starts weeks on Monday", () => {
    expect(weekdayIndex("2026-07-13")).toBe(0);
    expect(startOfWeek("2026-07-19")).toBe("2026-07-13");
    expect(startOfWeek("2026-07-13")).toBe("2026-07-13");
  });

  it("names recent days", () => {
    const names = [0, 1, 2, 6, 7].map((ago) => formatRecentDate(addDays(TODAY, -ago), TODAY));
    expect(names).toEqual(["today", "yesterday", "Monday", "Thursday", "8 Jul 2026"]);
  });

  it("formats dates in British English", () => {
    expect(formatDate("2026-12-25")).toBe("25 Dec 2026");
    expect(formatDate("2026-09-01")).toBe("1 Sep 2026");
  });
});

describe("grid", () => {
  it("covers 53 weeks from a Monday to today", () => {
    const { days } = buildGrid(TODAY, "2026-07-01");
    expect(weekdayIndex(days[0] ?? "")).toBe(0);
    expect(days.at(-1)).toBe(TODAY);
    expect(Math.ceil(days.length / 7)).toBe(53);
  });

  it("reaches back to an earlier first entry", () => {
    const { days } = buildGrid(TODAY, "2024-02-29");
    expect(days[0]).toBe("2024-02-26");
  });
});

describe("stats", () => {
  const sessions = [
    makeSession("2025-12-31", 100),
    makeSession("2026-01-01", 10),
    makeSession("2026-07-01", 20),
    makeSession("2026-07-12", 5), // Sunday, so last week
    makeSession("2026-07-13", 7), // Monday
    makeSession(TODAY, 8),
  ];
  const books = [
    makeBook({ status: "finished", finishedOn: "2026-02-01" }),
    makeBook({ status: "finished", finishedOn: "2025-12-31" }),
    makeBook(),
  ];
  const stats = computeStats(books, sessions, TODAY);

  it("totals the week, month and year", () => {
    expect(stats).toMatchObject({ week: 15, month: 40, year: 50, finishedThisYear: 1 });
  });
  it("splits this year by weekday and month", () => {
    expect(stats.byWeekday).toEqual([7, 0, 28, 10, 0, 0, 5]);
    expect(stats.byMonth).toEqual([10, 0, 0, 0, 0, 0, 40]);
  });
  it("averages over 30 days, or fewer when the first entry is recent", () => {
    expect(stats.averagePerDay).toBeCloseTo(40 / 30);
    const recent = computeStats([], [makeSession("2026-07-14", 10)], TODAY);
    expect(recent).toMatchObject({ averageDays: 2, averagePerDay: 5 });
    expect(computeStats([], [], TODAY).averagePerDay).toBe(0);
  });
});

describe("books", () => {
  it("searches titles and authors without accents or case", () => {
    const book = makeBook({ title: "Les Misérables", author: "Victor Hugo" });
    expect(matchesSearch(book, "miserables hugo")).toBe(true);
    expect(matchesSearch(book, "")).toBe(true);
    expect(matchesSearch(book, "austen")).toBe(false);
    const quoted = makeBook({ title: "The “Genius”" });
    expect(matchesSearch(quoted, '"genius"')).toBe(true);
    expect(matchesSearch(makeBook({ title: 'The "Genius"' }), "“genius”")).toBe(true);
  });

  it("groups by status with the most recently read first", () => {
    const a = makeBook();
    const b = makeBook();
    const done = makeBook({ status: "finished", finishedOn: TODAY });
    const sessions = sessionsByBook([
      makeSession("2026-07-01", 1, { bookId: a.id }),
      makeSession("2026-07-02", 1, { bookId: b.id }),
    ]);
    expect(groupByStatus([a, b, done], sessions)).toEqual([
      { status: "reading", books: [b, a] },
      { status: "finished", books: [done] },
    ]);
  });

  test.each(Object.entries(BOOK_COLOURS))("%s spines are readable with white text", (_, { hex }) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
      const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    expect(1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("backup reminder", () => {
  const due = (lastBackupAt?: string, books = [makeBook()]) =>
    isBackupDue({ books, sessions: [], settings: { ...DEFAULT_SETTINGS, lastBackupAt } }, TODAY);

  it("is due with data and no backup in the last 30 days", () => {
    expect(due()).toBe(true);
    expect(due("2026-06-14T12:00:00.000Z")).toBe(true);
    expect(due("2026-06-15T12:00:00.000Z")).toBe(false);
    expect(due(undefined, [])).toBe(false);
  });
});
