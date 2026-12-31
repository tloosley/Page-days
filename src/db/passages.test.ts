import Dexie from "dexie";
import { describe, expect, it } from "vitest";
import { parseBackup } from "../domain/backup";
import { toLocalDate } from "../domain/dates";
import { DEFAULT_SETTINGS } from "../domain/types";
import { makeBook, makePassage, makeSession } from "../test/factories";
import {
  addBook,
  addPassage,
  deleteAllData,
  deleteBook,
  deletePassage,
  exportBackup,
  importBackup,
  readAgain,
  updateBook,
  updatePassage,
  updateSettings,
} from "./actions";
import { db, readAll } from "./db";

const today = toLocalDate(new Date());

function read(text: string) {
  const parsed = parseBackup(text, today);
  if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
  return parsed.backup;
}

async function addBookWith(...passages: Parameters<typeof makePassage>[0][]) {
  const book = makeBook({ title: "Emma", totalPages: 300 });
  await db.books.add(book);
  await db.passages.bulkAdd(passages.map((fields) => makePassage({ bookId: book.id, ...fields })));
  return book;
}

describe("upgrading the database", () => {
  it("keeps everything from version 1", async () => {
    db.close();
    await Dexie.delete("page-days");
    const old = new Dexie("page-days");
    old.version(1).stores({
      books: "id, status",
      sessions: "id, bookId, date",
      goals: "effectiveFrom",
      settings: "id",
    });
    const book = makeBook({ notes: "Slow start", rating: 4 });
    const session = makeSession("2026-05-01", 20, { bookId: book.id, note: "On the train" });
    const goals = [{ effectiveFrom: "2026-04-01", pagesPerDay: 35 }];
    const settings = { id: "settings", theme: "dark", yearlyBookGoal: 12 };
    await old.table("books").add(book);
    await old.table("sessions").add(session);
    await old.table("goals").bulkAdd(goals);
    await old.table("settings").add(settings);
    old.close();

    await db.open();
    expect(db.verno).toBe(4);
    expect(await readAll()).toEqual({
      books: [book],
      sessions: [session],
      passages: [],
      words: [],
      challenges: [],
      goals,
      settings: { id: "settings", theme: "dark", bookGoals: [{ fromYear: 2026, books: 12 }] },
    });
    await addPassage({ bookId: book.id, kind: "quote", text: "Kept" });
    expect(await db.passages.count()).toBe(1);
  });
});

describe("quotes and thoughts", () => {
  it("adds, edits and deletes, each with undo", async () => {
    const book = await addBookWith();
    const added = await addPassage({ bookId: book.id, kind: "quote", text: " One\n\nTwo \n", page: 300 });
    expect(added.value).toMatchObject({ kind: "quote", text: "One\n\nTwo", page: 300 });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const { id } = added.value;

    const edited = await updatePassage(id, { kind: "thought", text: "Three" });
    expect(await db.passages.get(id)).toMatchObject({ kind: "thought", text: "Three" });
    expect(await db.passages.get(id)).not.toHaveProperty("page");
    await expect(added.undo()).rejects.toThrow("changed since");
    await edited.undo();
    expect(await db.passages.get(id)).toEqual(added.value);

    const deleted = await deletePassage(id);
    expect(await db.passages.count()).toBe(0);
    await expect(updatePassage(id, { kind: "quote", text: "Four" })).rejects.toThrow("already been deleted");
    await deleted.undo();
    expect(await db.passages.get(id)).toEqual(added.value);
    await added.undo();
    expect(await db.passages.count()).toBe(0);
  });

  it("rejects empty text, bad pages and missing books without saving", async () => {
    const { id: bookId } = await addBookWith();
    await expect(addPassage({ bookId, kind: "thought", text: " \n" })).rejects.toThrow("Enter the thought.");
    await expect(addPassage({ bookId, kind: "quote", text: "A", page: 301 })).rejects.toThrow("last page is 300");
    await expect(addPassage({ bookId, kind: "quote", text: "A", page: null })).rejects.toThrow("whole page number");
    await expect(addPassage({ bookId: "gone", kind: "quote", text: "A" })).rejects.toThrow("has been deleted");
    expect(await db.passages.count()).toBe(0);
  });

  it("keeps a page past the end when the book gets shorter, and lets the text be edited", async () => {
    const book = await addBookWith({ page: 250 });
    await updateBook(book.id, { ...book, totalPages: 200 });
    const [passage] = await db.passages.toArray();
    if (!passage) throw new Error("The passage has gone");
    expect(passage.page).toBe(250);
    await updatePassage(passage.id, { kind: "quote", text: "Corrected", page: 250 });
    await expect(updatePassage(passage.id, { kind: "quote", text: "A", page: 240 })).rejects.toThrow("last page is 200");

    const deleted = await deletePassage(passage.id);
    await deleted.undo();
    const file = await exportBackup();
    expect(read(JSON.stringify(file)).data.passages[0]).toMatchObject({ text: "Corrected", page: 250 });
  });

  it("deletes them with their book, and undo restores all of it", async () => {
    const book = await addBookWith({ page: 3 }, { kind: "thought", text: "Hm" });
    await db.sessions.add(makeSession(today, 5, { bookId: book.id }));
    await db.books.add(makeBook({ id: "other" }));
    await db.passages.add(makePassage({ bookId: "other" }));
    const before = await readAll();
    const deleted = await deleteBook(book.id);
    expect((await db.passages.toArray()).map((passage) => passage.bookId)).toEqual(["other"]);
    await deleted.undo();
    expect(await readAll()).toEqual(before);
  });

  it("does not bring one back for a book that has gone", async () => {
    const book = await addBookWith({});
    const [passage] = await db.passages.toArray();
    const deleted = await deletePassage(passage?.id ?? "");
    await deleteBook(book.id);
    await expect(deleted.undo()).rejects.toThrow("has been deleted");
    expect(await db.passages.count()).toBe(0);
  });

  it("leaves out any whose book was deleted by an older version, so that backups stay valid", async () => {
    const book = await addBookWith({});
    await db.books.delete(book.id);
    expect((await readAll()).passages).toEqual([]);
    expect(read(JSON.stringify(await exportBackup())).data.passages).toEqual([]);
  });

  it("does not undo adding a book that has been added to since", async () => {
    const before = makeBook();
    const { value: book, undo } = await addBook(before);
    await db.passages.add(makePassage({ bookId: book.id }));
    await expect(undo()).rejects.toThrow("added to since");
    await db.passages.clear();
    await db.sessions.add(makeSession(today, 5, { bookId: book.id }));
    await expect(undo()).rejects.toThrow("added to since");
    expect(await db.books.count()).toBe(1);
    await db.sessions.clear();
    await undo();
    expect(await db.books.count()).toBe(0);
  });

  it("stays with the first reading after 'Read again'", async () => {
    const book = await addBookWith({});
    await readAgain(book.id);
    expect((await db.passages.toArray()).map((passage) => passage.bookId)).toEqual([book.id]);
  });
});

/** As saved by the first release. Written out, so that it can't change with the code. */
const VERSION_1_FILE = `{
  "app": "page-days",
  "version": 1,
  "exportedAt": "2026-06-20T18:30:00.000Z",
  "data": {
    "books": [
      {
        "id": "3f0c", "title": "Middlemarch", "author": "George Eliot", "totalPages": 880, "startPage": 10,
        "status": "reading", "colour": "moss", "startedOn": "2026-06-01", "notes": "Slow start.\\nWorth it.",
        "createdAt": "2026-06-01T08:00:00.000Z", "updatedAt": "2026-06-02T08:00:00.000Z"
      },
      {
        "id": "91ab", "title": "Emma", "totalPages": 474, "startPage": 0, "status": "finished",
        "colour": "plum", "finishedOn": "2026-05-04", "rating": 5,
        "createdAt": "2026-06-01T08:05:00.000Z", "updatedAt": "2026-06-01T08:05:00.000Z"
      }
    ],
    "sessions": [
      {
        "id": "77de", "bookId": "3f0c", "date": "2026-06-01", "pages": 24, "note": "On the train",
        "createdAt": "2026-06-01T21:00:00.000Z", "updatedAt": "2026-06-01T21:00:00.000Z"
      }
    ],
    "goals": [{ "effectiveFrom": "2026-06-01", "pagesPerDay": 20 }],
    "settings": {
      "id": "settings", "theme": "dark", "yearlyBookGoal": 12, "lastBackupAt": "2026-06-20T18:30:00.000Z"
    }
  }
}`;

describe("backups with quotes and thoughts", () => {
  it("imports a version 1 file in full, replacing what was there", async () => {
    await addBookWith({});
    await updateSettings({ showPassages: true });
    const { data } = JSON.parse(VERSION_1_FILE) as { data: { settings: object } };
    const settings: Record<string, unknown> = { ...data.settings, bookGoals: [{ fromYear: 2026, books: 12 }] };
    delete settings.yearlyBookGoal;
    await importBackup(read(VERSION_1_FILE));
    expect(await readAll()).toEqual({ ...data, passages: [], words: [], challenges: [], settings });
  });

  it("restores identical data after export, clear and import", async () => {
    await addBookWith({ page: 3, text: "One\n\n“Two” & <three>" }, { kind: "thought" });
    await updateSettings({ showPassages: true });
    const file = await exportBackup();
    expect(file.version).toBe(4);
    await updateSettings({ lastBackupAt: file.exportedAt });
    const before = await readAll();

    await deleteAllData();
    expect(await readAll()).toMatchObject({ books: [], passages: [], settings: DEFAULT_SETTINGS });
    expect((await readAll()).settings.showPassages).toBeUndefined();
    await importBackup(read(JSON.stringify(file)));
    expect(await readAll()).toEqual(before);
  });

  it("imports a version 2 file, which has passages and one undated yearly goal", async () => {
    await addBookWith({ page: 3 });
    const file = await exportBackup();
    const settings = { ...file.data.settings, yearlyBookGoal: 24, showPassages: true };
    await importBackup(read(JSON.stringify({ ...file, version: 2, data: { ...file.data, settings } })));
    const after = await readAll();
    expect(after.passages).toEqual(file.data.passages);
    expect(after.settings).toMatchObject({ showPassages: true, bookGoals: [{ fromYear: 2026, books: 24 }] });
    expect(after.settings).not.toHaveProperty("yearlyBookGoal");
  });

  it("rejects other versions and invalid passages", async () => {
    await addBookWith({ page: 3 });
    const good = await exportBackup();
    const [first] = good.data.passages;
    const change = (data: object) => ({ ...good, data: { ...good.data, ...data } });
    const passage = (fields: object) => change({ passages: [{ ...first, ...fields }] });
    expect(parseBackup(JSON.stringify(good), today).ok).toBe(true);
    const invalid = {
      "version 0": { ...good, version: 0 },
      "version 5": { ...good, version: 5 },
      "version as text": { ...good, version: "2" },
      "no version": { ...good, version: undefined },
      "a missing list": change({ passages: undefined }),
      "an unknown kind": passage({ kind: "poem" }),
      "empty text": passage({ text: "  " }),
      "no text": passage({ text: undefined }),
      "no id": passage({ id: undefined }),
      "a negative page": passage({ page: -1 }),
      "a fractional page": passage({ page: 1.5 }),
      "a page as text": passage({ page: "3" }),
      "a bad timestamp": passage({ createdAt: "yesterday" }),
      "a missing timestamp": passage({ updatedAt: undefined }),
      "a book that is not there": passage({ bookId: "gone" }),
      "a repeated passage": change({ passages: [first, first] }),
      "a setting that is not a boolean": change({ settings: { ...good.data.settings, showPassages: "yes" } }),
    };
    for (const [name, file] of Object.entries(invalid)) {
      expect(parseBackup(JSON.stringify(file), today).ok, name).toBe(false);
    }
  });
});
