import { beforeEach, describe, expect, it } from "vitest";
import { createBackup, parseBackup } from "../domain/backup";
import { addDays, toLocalDate } from "../domain/dates";
import { makeBook, makeSession } from "../test/factories";
import {
  addBook,
  addEntry,
  deleteAllData,
  deleteBook,
  deleteEntry,
  exportBackup,
  finishBook,
  importBackup,
  readAgain,
  setDailyGoal,
  updateBook,
  updateEntry,
  updateSettings,
} from "./actions";
import { db, readAll } from "./db";

const today = toLocalDate(new Date());
const yesterday = addDays(today, -1);

describe("logging", () => {
  const log = (bookId: string, amount: number, date = today, mode: "page" | "pages" = "pages") =>
    addEntry({ bookId, mode, amount, date });

  it("saves 15 pages for 'now on page 60' from page 45", async () => {
    const book = makeBook({ startPage: 45, totalPages: 100 });
    await db.books.add(book);
    const saved = await log(book.id, 60, today, "page");
    expect(saved.value.session.pages).toBe(15);
  });

  it("rejects entries past the last page, future dates and pages already reached without saving", async () => {
    const book = makeBook({ totalPages: 50 });
    await db.books.add(book);
    await expect(log(book.id, 51)).rejects.toThrow("past the last page");
    await expect(log(book.id, 5, addDays(today, 1))).rejects.toThrow("future");
    await expect(log(book.id, 0, yesterday, "page")).rejects.toThrow("Enter a page after 0");
    expect(await db.sessions.count()).toBe(0);
  });

  it("starts a wanted book, and undo restores it exactly", async () => {
    const book = makeBook({ status: "want" });
    await db.books.add(book);
    const saved = await log(book.id, 5, yesterday);
    expect(await db.books.get(book.id)).toMatchObject({ status: "reading", startedOn: yesterday });
    await saved.undo();
    expect(await db.books.get(book.id)).toEqual(book);
    expect(await db.sessions.count()).toBe(0);
  });

  it("moves pages from the next entry to a past date, and undo restores both exactly", async () => {
    const book = makeBook({ totalPages: 110, startedOn: yesterday });
    await db.books.add(book);
    await db.sessions.bulkAdd([
      makeSession(addDays(today, -5), 40, { bookId: book.id }),
      makeSession(yesterday, 70, { bookId: book.id, note: "On the train" }),
    ]);
    const before = await readAll();
    const date = addDays(today, -3);
    const saved = await log(book.id, 70, date, "page");
    expect(saved.value).toMatchObject({ session: { date, pages: 30 }, reachedEnd: false, movedFrom: { pages: 70 } });
    const pages = (await db.sessions.orderBy("date").toArray()).map((session) => session.pages);
    expect(pages).toEqual([40, 30, 40]);
    expect(await db.books.get(book.id)).toMatchObject({ status: "reading", startedOn: date });
    await saved.undo();
    expect(await readAll()).toEqual(before);
  });

  it("changes nothing when the next entry has too few pages to move", async () => {
    const book = makeBook();
    await db.books.add(book);
    await db.sessions.add(makeSession(today, 20, { bookId: book.id }));
    const before = await readAll();
    await expect(log(book.id, 20, yesterday, "page")).rejects.toThrow("highest page you can enter is 19");
    expect(await readAll()).toEqual(before);
  });

  it("adds 'pages read' on a past date without touching later entries", async () => {
    const book = makeBook();
    const later = makeSession(today, 20, { bookId: book.id });
    await db.books.add(book);
    await db.sessions.add(later);
    const saved = await log(book.id, 5, yesterday);
    expect(saved.value.movedFrom).toBeUndefined();
    expect(await db.sessions.get(later.id)).toEqual(later);
  });

  it("refuses to undo over a later change", async () => {
    const book = makeBook();
    await db.books.add(book);
    const saved = await log(book.id, 5);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await updateEntry(saved.value.session.id, { pages: 9, date: today });
    await expect(saved.undo()).rejects.toThrow("changed since");
    expect((await db.sessions.toArray()).map((session) => session.pages)).toEqual([9]);
  });

  it("reopens a finished book when an entry is shortened or deleted", async () => {
    const book = makeBook({ totalPages: 50 });
    await db.books.add(book);
    const saved = await log(book.id, 50);
    expect(saved.value.reachedEnd).toBe(true);
    const { id } = saved.value.session;
    await finishBook(book.id, today, 4);

    await updateEntry(id, { pages: 50, date: today, note: "The end" });
    expect((await db.books.get(book.id))?.status).toBe("finished");
    const shortened = await updateEntry(id, { pages: 40, date: today });
    const reopened = await db.books.get(book.id);
    expect(reopened?.status).toBe("reading");
    expect(reopened?.finishedOn).toBeUndefined();

    await shortened.undo();
    expect((await db.books.get(book.id))?.status).toBe("finished");
    await deleteEntry(id);
    expect((await db.books.get(book.id))?.status).toBe("reading");
  });
});

describe("books", () => {
  it("rejects a finish date before the last entry", async () => {
    const book = makeBook({ startedOn: addDays(today, -5) });
    await db.books.add(book);
    await db.sessions.add(makeSession(today, 5, { bookId: book.id }));
    await expect(finishBook(book.id, yesterday)).rejects.toThrow("before the last entry");
    await finishBook(book.id, today);
  });

  it("rejects page counts that do not fit the entries", async () => {
    const { value: book } = await addBook({
      title: " Emma ", totalPages: 100, startPage: 10, colour: "teal", status: "reading",
    });
    expect(book.title).toBe("Emma");
    await addEntry({ bookId: book.id, mode: "pages", amount: 40, date: today });
    const details = { title: "Emma", startPage: 10, colour: "teal", startedOn: today };
    await expect(updateBook(book.id, { ...details, totalPages: 49 })).rejects.toThrow("reaches page 50");
    await updateBook(book.id, { ...details, totalPages: 50 });
    expect((await db.books.get(book.id))?.totalPages).toBe(50);
  });

  it("deletes a book with its entries, and undo brings both back", async () => {
    const book = makeBook();
    await db.books.add(book);
    await db.sessions.bulkAdd([
      makeSession(today, 5, { bookId: book.id }),
      makeSession(today, 6, { bookId: book.id }),
    ]);
    const before = await readAll();
    const deleted = await deleteBook(book.id);
    expect(await db.sessions.count()).toBe(0);
    await deleted.undo();
    expect(await readAll()).toEqual(before);
  });

  it("reads again with a new record and no entries", async () => {
    const book = makeBook({
      status: "finished",
      startPage: 120,
      finishedOn: today,
      rating: 5,
      notes: "Loved it",
    });
    await db.books.add(book);
    const { value: again } = await readAgain(book.id);
    expect(again.id).not.toBe(book.id);
    expect(again).toMatchObject({ title: book.title, totalPages: 300, startPage: 0, status: "reading" });
    expect(again.finishedOn).toBeUndefined();
    expect(await db.books.get(book.id)).toEqual(book);
  });
});

describe("backup", () => {
  beforeEach(async () => {
    const book = makeBook({ author: "George Eliot", rating: 5, notes: "Good", startedOn: yesterday });
    await db.books.bulkAdd([book, makeBook({ status: "want" })]);
    await db.sessions.bulkAdd([
      makeSession(yesterday, 20, { bookId: book.id }),
      makeSession(today, 12, { bookId: book.id, note: "On the train" }),
    ]);
    await setDailyGoal(40);
    await updateSettings({ yearlyBookGoal: 12, theme: "dark" });
  });

  it("restores identical data after export, clear and import", async () => {
    const file = await exportBackup();
    await updateSettings({ lastBackupAt: file.exportedAt });
    const before = await readAll();

    await deleteAllData();
    expect((await readAll()).books).toEqual([]);

    const parsed = parseBackup(JSON.stringify(file), today);
    if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
    await importBackup(parsed.backup);
    expect(await readAll()).toEqual(before);
  });

  it("rejects invalid files and leaves the data alone", async () => {
    const before = await readAll();
    const good = createBackup(before, new Date().toISOString());
    const [first, ...others] = before.sessions;
    const change = (data: object) => JSON.stringify({ ...good, data: { ...good.data, ...data } });
    const invalid = {
      "not JSON": "{",
      "another app's file": "[]",
      "a newer version": JSON.stringify({ ...good, version: 3 }),
      "missing books": change({ books: undefined }),
      "a fractional page count": change({ sessions: [{ ...first, pages: 1.5 }, ...others] }),
      "an impossible date": change({ sessions: [{ ...first, date: "2026-02-30" }, ...others] }),
      "a future date": change({ sessions: [{ ...first, date: "2999-01-01" }, ...others] }),
      "an orphaned entry": change({ sessions: [{ ...first, bookId: "gone" }, ...others] }),
      "entries past the last page": change({ sessions: [{ ...first, pages: 299 }, ...others] }),
      "a repeated entry": change({ sessions: [first, first] }),
      "an unknown status": change({ books: before.books.map((book) => ({ ...book, status: "lost" })) }),
      "missing settings": change({ settings: undefined }),
    };
    for (const [name, text] of Object.entries(invalid)) {
      expect(parseBackup(text, today).ok, name).toBe(false);
    }
    expect(await readAll()).toEqual(before);
  });

  it("rolls everything back if writing fails part-way", async () => {
    const before = await readAll();
    const file = createBackup(before, new Date().toISOString());
    const [first] = file.data.sessions;
    if (!first) throw new Error("No entries");
    // Passes no validation, but proves the transaction is all or nothing.
    const broken = { ...file, data: { ...file.data, sessions: [first, first] } };
    await expect(importBackup(broken)).rejects.toThrow();
    expect(await readAll()).toEqual(before);
  });
});
