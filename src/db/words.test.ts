import { describe, expect, it } from "vitest";
import { parseBackup } from "../domain/backup";
import { toLocalDate } from "../domain/dates";
import { makeBook, makeChallenge, makeWord } from "../test/factories";
import {
  addChallenge,
  addWord,
  deleteAllData,
  deleteBook,
  deleteChallenge,
  deleteWord,
  exportBackup,
  importBackup,
  updateChallenge,
  updateSettings,
  updateWord,
} from "./actions";
import { db, readAll } from "./db";

const today = toLocalDate(new Date());

async function seed() {
  await db.books.bulkAdd([
    makeBook({ id: "emma", totalPages: 300 }),
    makeBook({ id: "other", status: "finished", finishedOn: "2026-02-01" }),
  ]);
}

describe("new words", () => {
  it("adds, edits and deletes, each with undo", async () => {
    await seed();
    const added = await addWord({ bookId: "emma", word: " valetudinarian ", meaning: " ", page: 9 });
    const { id } = added.value;
    expect(await db.words.get(id)).toMatchObject({ word: "valetudinarian", page: 9 });
    expect(await db.words.get(id)).not.toHaveProperty("meaning");
    await new Promise((resolve) => setTimeout(resolve, 5));
    const edited = await updateWord(id, { word: "valetudinarian", meaning: "someone anxious about health" });
    expect(await db.words.get(id)).toMatchObject({ meaning: "someone anxious about health" });
    await expect(added.undo()).rejects.toThrow("changed since");
    await edited.undo();
    const deleted = await deleteWord(id);
    expect(await db.words.count()).toBe(0);
    await expect(updateWord(id, { word: "a" })).rejects.toThrow("already been deleted");
    await deleted.undo();
    expect(await db.words.get(id)).toMatchObject({ word: "valetudinarian", page: 9 });
  });

  it("rejects no word, a bad page and a missing book", async () => {
    await seed();
    await expect(addWord({ bookId: "emma", word: " " })).rejects.toThrow("Enter the word.");
    await expect(addWord({ bookId: "emma", word: "a", page: 301 })).rejects.toThrow("last page is 300");
    await expect(addWord({ bookId: "emma", word: "a", page: null })).rejects.toThrow("whole page number");
    await expect(addWord({ bookId: "gone", word: "a" })).rejects.toThrow("has been deleted");
    expect(await db.words.count()).toBe(0);
  });
});

describe("challenges", () => {
  it("adds, edits and deletes, each with undo", async () => {
    await seed();
    const added = await addChallenge({ title: " Classics ", target: 3, bookIds: ["emma", "emma", "gone"] });
    const { id } = added.value;
    expect(await db.challenges.get(id)).toMatchObject({ title: "Classics", target: 3, bookIds: ["emma"] });
    const edited = await updateChallenge(id, { title: "Classics", target: 2, bookIds: ["other"] });
    expect(await db.challenges.get(id)).toMatchObject({ target: 2, bookIds: ["other"] });
    await edited.undo();
    const deleted = await deleteChallenge(id);
    expect(await db.challenges.count()).toBe(0);
    expect(await db.books.count()).toBe(2);
    await deleted.undo();
    expect(await db.challenges.get(id)).toMatchObject({ target: 3, bookIds: ["emma"] });
  });

  it("needs a name and a number of books", async () => {
    await expect(addChallenge({ title: "", target: 3, bookIds: [] })).rejects.toThrow("Enter a name");
    for (const target of [null, 0]) {
      await expect(addChallenge({ title: "A", target, bookIds: [] })).rejects.toThrow("whole number of books");
    }
  });
});

it("deletes a book's words and its place in challenges, and undo restores all of it", async () => {
  await seed();
  await db.words.bulkAdd([makeWord({ bookId: "emma" }), makeWord({ id: "kept", bookId: "other" })]);
  await db.challenges.bulkAdd([
    makeChallenge({ id: "both", bookIds: ["emma", "other"] }),
    makeChallenge({ id: "untouched", bookIds: ["other"] }),
  ]);
  const before = await readAll();
  const deleted = await deleteBook("emma");
  const after = await readAll();
  expect(after.words.map(({ id }) => id)).toEqual(["kept"]);
  expect(after.challenges.map(({ bookIds }) => bookIds)).toEqual([["other"], ["other"]]);
  await deleted.undo();
  expect(await readAll()).toEqual(before);
});

it("leaves out what an older version's deletion left behind, so that backups stay valid", async () => {
  await seed();
  await db.words.add(makeWord({ bookId: "emma" }));
  await db.challenges.add(makeChallenge({ bookIds: ["emma", "other"] }));
  await db.books.delete("emma");
  const parsed = parseBackup(JSON.stringify(await exportBackup()), today);
  expect(parsed.ok && parsed.backup.data).toMatchObject({ words: [], challenges: [{ bookIds: ["other"] }] });
});

describe("backups", () => {
  async function file() {
    await seed();
    await db.words.add(makeWord({ bookId: "emma", page: 3 }));
    await db.challenges.add(makeChallenge({ bookIds: ["emma", "other"] }));
    await updateSettings({ weeklyPages: 150, monthlyPages: 600 });
    return exportBackup();
  }
  const read = (value: object) => parseBackup(JSON.stringify(value), today);

  it("restores words, challenges and goals exactly", async () => {
    const exported = await file();
    await updateSettings({ lastBackupAt: exported.exportedAt });
    const before = await readAll();
    await deleteAllData();
    expect(await readAll()).toMatchObject({ words: [], challenges: [] });
    const parsed = read(exported);
    if (!parsed.ok) throw new Error(parsed.errors.join());
    await importBackup(parsed.backup);
    expect(await readAll()).toEqual(before);
  });

  it("reads a version 3 file, which has neither", async () => {
    const { data, ...rest } = await file();
    const old = { ...data, words: undefined, challenges: undefined, settings: { ...data.settings, bookGoals: [{ fromYear: 2025, books: 9 }] } };
    const parsed = read({ ...rest, version: 3, data: old });
    expect(parsed.ok && parsed.backup.data).toMatchObject({
      words: [],
      challenges: [],
      settings: { bookGoals: [{ fromYear: 2025, books: 9 }] },
    });
  });

  it("rejects invalid ones", async () => {
    const good = await file();
    const [word] = good.data.words;
    const [challenge] = good.data.challenges;
    const invalid = {
      "missing words": { words: undefined },
      "an empty word": { words: [{ ...word, word: " " }] },
      "a word's bad page": { words: [{ ...word, page: 1.5 }] },
      "a word's missing book": { words: [{ ...word, bookId: "gone" }] },
      "a repeated word id": { words: [word, word] },
      "missing challenges": { challenges: undefined },
      "a target of 0": { challenges: [{ ...challenge, target: 0 }] },
      "no list of books": { challenges: [{ ...challenge, bookIds: undefined }] },
      "a book that isn't text": { challenges: [{ ...challenge, bookIds: [3] }] },
      "a book that isn't there": { challenges: [{ ...challenge, bookIds: ["gone"] }] },
      "a book twice": { challenges: [{ ...challenge, bookIds: ["emma", "emma"] }] },
      "a weekly goal of 0": { settings: { ...good.data.settings, weeklyPages: 0 } },
      "a monthly goal as text": { settings: { ...good.data.settings, monthlyPages: "600" } },
    };
    expect(read(good).ok).toBe(true);
    for (const [name, data] of Object.entries(invalid)) {
      expect(read({ ...good, data: { ...good.data, ...data } }).ok, name).toBe(false);
    }
  });
});
