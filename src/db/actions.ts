import type { Table } from "dexie";
import { compact, createBackup, type BackupFile } from "../domain/backup";
import { addDays, dateParts, formatDate, isLocalDate, toLocalDate } from "../domain/dates";
import { planBookGoalChange, planGoalChange } from "../domain/goals";
import { isLoggable } from "../domain/books";
import { checkPassagePage } from "../domain/passages";
import {
  afterEntryChanged,
  afterLogging,
  checkEntryDate,
  checkPageRange,
  currentPage,
  earliestDate,
  latestSession,
  planEdit,
  planEntry,
  sumPages,
  type Checked,
  type EntryMode,
  type EntryPlan,
} from "../domain/progress";
import {
  DEFAULT_SETTINGS,
  type Book,
  type BookStatus,
  type Challenge,
  type LocalDate,
  type Passage,
  type PassageKind,
  type Rating,
  type Session,
  type Settings,
  type Word,
} from "../domain/types";
import { db, readAll } from "./db";
import { UserError } from "./errors";
import { requestPersistentStorage } from "./persistence";

/** One record before and after a write. A missing side means it did not exist. */
type Change =
  | { table: "books"; before?: Book; after?: Book }
  | { table: "sessions"; before?: Session; after?: Session }
  | { table: "passages"; before?: Passage; after?: Passage }
  | { table: "words"; before?: Word; after?: Word }
  | { table: "challenges"; before?: Challenge; after?: Challenge };

const recordTables = [db.books, db.sessions, db.passages, db.words, db.challenges];

export interface Saved<T> {
  value: T;
  /** Puts every record back as it was, or fails without changing anything. */
  undo: () => Promise<void>;
}

const now = () => new Date().toISOString();
const today = () => toLocalDate(new Date());

function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function unwrap<T>(checked: Checked<T>): T {
  if (!checked.ok) throw new UserError(checked.error);
  return checked.value;
}

function trimmed(text: string | undefined): string | undefined {
  return text?.trim() || undefined;
}

/** Runs a write to books and everything kept about them in one transaction and returns a way to undo it. */
async function save<T>(
  plan: () => Promise<{ value: T; changes: Change[] }>,
): Promise<Saved<T>> {
  const { value, changes } = await db.transaction("rw", recordTables, async () => {
    const planned = await plan();
    await apply(planned.changes);
    return planned;
  });
  void requestPersistentStorage();
  return {
    value,
    undo: () =>
      db.transaction("rw", recordTables, async () => {
        for (const change of changes) {
          const key = (change.after ?? change.before)?.id ?? "";
          const current = await tableOf(change).get(key);
          if (current?.updatedAt !== change.after?.updatedAt) {
            throw new UserError("Can’t undo: this has been changed since.");
          }
        }
        await apply(
          changes.map(
            (change) => ({ table: change.table, before: change.after, after: change.before }) as Change,
          ),
        );
      }),
  };
}

/** Every record table has text ids, so a change can be read and written without knowing its kind. */
function tableOf(change: Change): Table<{ id: string; updatedAt: string }, string> {
  return db[change.table] as unknown as Table<{ id: string; updatedAt: string }, string>;
}

async function apply(changes: readonly Change[]): Promise<void> {
  const bookIds = new Set<string>();
  const removed = new Set<string>();
  for (const change of changes) {
    const record = change.after ?? change.before;
    if (!record) continue;
    if (change.after) await tableOf(change).put(compact(change.after));
    else await tableOf(change).delete(record.id);
    if (change.table === "books") {
      if (!change.after) removed.add(record.id);
      bookIds.add(record.id);
    } else if ("bookId" in record) {
      bookIds.add(record.bookId);
    }
  }
  // Whatever the change, entries must belong to a book and fit inside it. Passages and words need
  // only belong to one: their page may be past the end of a book whose page count has been reduced.
  for (const bookId of bookIds) {
    const book = await db.books.get(bookId);
    const sessions = await sessionsOf(bookId);
    if (!book) {
      if (sessions.length === 0 && (await passagesOf(bookId)).length === 0 && (await wordsOf(bookId)).length === 0) continue;
      throw new UserError(
        removed.has(bookId) ? "This book has been added to since." : "That book has been deleted.",
      );
    }
    if (currentPage(book, sessions) > book.totalPages) {
      throw new UserError("That would take the book past its last page.");
    }
  }
}

function sessionsOf(bookId: string): Promise<Session[]> {
  return db.sessions.where("bookId").equals(bookId).toArray();
}

function passagesOf(bookId: string): Promise<Passage[]> {
  return db.passages.where("bookId").equals(bookId).toArray();
}

function wordsOf(bookId: string): Promise<Word[]> {
  return db.words.where("bookId").equals(bookId).toArray();
}

async function getBook(id: string): Promise<Book> {
  const book = await db.books.get(id);
  if (!book) throw new UserError("That book has been deleted.");
  return book;
}

/** A change record for a book, or none when the rules left it as it was. */
function bookChange(before: Book, after: Book): Change[] {
  return before === after ? [] : [{ table: "books", before, after: { ...after, updatedAt: now() } }];
}

function editBook(id: string, edit: (book: Book) => Book | Promise<Book>): Promise<Saved<Book>> {
  return save(async () => {
    const before = await getBook(id);
    const after = await edit(before);
    return { value: after, changes: bookChange(before, after) };
  });
}

// Books

export interface BookDetails {
  title: string;
  author?: string;
  totalPages: number | null;
  startPage: number | null;
  colour: string;
  notes?: string;
  startedOn?: LocalDate;
  finishedOn?: LocalDate;
}

function checkDetails(details: BookDetails, sessions: readonly Session[], finished: boolean) {
  const title = details.title.trim();
  if (!title) throw new UserError("Enter a title.");
  const { totalPages, startPage, startedOn } = details;
  const errors = checkPageRange(totalPages, startPage, sumPages(sessions));
  const error = errors.totalPages ?? errors.startPage;
  if (error || totalPages === null || startPage === null) throw new UserError(error ?? "");
  if (startedOn) {
    unwrap(checkEntryDate(startedOn, addDays(today(), 1)));
    const first = earliestDate(sessions);
    if (first && startedOn > first) {
      throw new UserError("The start date can’t be after the first entry for this book.");
    }
  }
  return {
    title,
    author: trimmed(details.author),
    totalPages,
    startPage,
    colour: details.colour,
    notes: trimmed(details.notes),
    startedOn,
    finishedOn: finished ? checkFinishDate(details.finishedOn, startedOn, sessions) : undefined,
  };
}

function checkFinishDate(
  finishedOn: LocalDate | undefined,
  startedOn: LocalDate | undefined,
  sessions: readonly Session[],
): LocalDate {
  if (!finishedOn || !isLocalDate(finishedOn)) throw new UserError("Enter the date you finished.");
  if (finishedOn > today()) throw new UserError("The finish date can’t be in the future.");
  if (startedOn && finishedOn < startedOn) {
    throw new UserError("The finish date can’t be before the start date.");
  }
  const last = latestSession(sessions)?.date;
  if (last && finishedOn < last) {
    throw new UserError(`The finish date can’t be before the last entry, on ${formatDate(last)}.`);
  }
  return finishedOn;
}

export function addBook(details: BookDetails & { status: BookStatus }): Promise<Saved<Book>> {
  return save(() => {
    const createdAt = now();
    const book: Book = {
      id: newId(),
      status: details.status,
      ...checkDetails(details, [], details.status === "finished"),
      createdAt,
      updatedAt: createdAt,
    };
    return Promise.resolve({ value: book, changes: [{ table: "books", after: book }] });
  });
}

export function updateBook(id: string, details: BookDetails): Promise<Saved<Book>> {
  return editBook(id, async (book) => ({
    ...book,
    ...checkDetails(details, await sessionsOf(id), book.status === "finished"),
  }));
}

/** Finishing needs a date, so it goes through `finishBook`. */
export function setStatus(id: string, status: Exclude<BookStatus, "finished">): Promise<Saved<Book>> {
  return editBook(id, (book) => ({ ...book, status, finishedOn: undefined }));
}

export function finishBook(id: string, finishedOn: LocalDate, rating?: Rating): Promise<Saved<Book>> {
  return editBook(id, async (book) => ({
    ...book,
    status: "finished",
    finishedOn: checkFinishDate(finishedOn, book.startedOn, await sessionsOf(id)),
    rating,
  }));
}

export function setRating(id: string, rating: Rating | undefined): Promise<Saved<Book>> {
  return editBook(id, (book) => ({ ...book, rating }));
}

/** A fresh record of the same book, from the beginning. The first reading keeps its entries, rating and notes. */
export function readAgain(id: string): Promise<Saved<Book>> {
  return save(async () => {
    const { title, author, totalPages, colour } = await getBook(id);
    const createdAt = now();
    const book: Book = {
      id: newId(),
      title,
      author,
      totalPages,
      startPage: 0,
      colour,
      status: "reading",
      createdAt,
      updatedAt: createdAt,
    };
    return { value: book, changes: [{ table: "books", after: book }] };
  });
}

export function deleteBook(id: string): Promise<Saved<Book>> {
  return save(async () => {
    const book = await getBook(id);
    const sessions = await sessionsOf(id);
    const passages = await passagesOf(id);
    const words = await wordsOf(id);
    const challenges = (await db.challenges.toArray()).filter(({ bookIds }) => bookIds.includes(id));
    return {
      value: book,
      changes: [
        { table: "books", before: book },
        ...sessions.map((session): Change => ({ table: "sessions", before: session })),
        ...passages.map((passage): Change => ({ table: "passages", before: passage })),
        ...words.map((word): Change => ({ table: "words", before: word })),
        ...challenges.map((before): Change => {
          const bookIds = before.bookIds.filter((bookId) => bookId !== id);
          return { table: "challenges", before, after: { ...before, bookIds, updatedAt: now() } };
        }),
      ],
    };
  });
}

// Entries

export interface NewEntry {
  bookId: string;
  mode: EntryMode;
  /** The page reached or the number of pages read, depending on `mode`. */
  amount: number | null;
  date: LocalDate;
  note?: string;
}

export interface EntryResult {
  book: Book;
  session: Session;
  /** The page the book is on now. */
  page: number;
  /** This change took an unfinished book to its last page. */
  reachedEnd: boolean;
  /** The next entry, as it was before pages moved to or from it. */
  moved?: Session;
}

export function addEntry(entry: NewEntry): Promise<Saved<EntryResult>> {
  return save(async () => {
    const book = await getBook(entry.bookId);
    if (!isLoggable(book)) {
      throw new UserError("Set this book to “Reading” before logging pages.");
    }
    const { date } = entry;
    const sessions = await sessionsOf(book.id);
    const { pages, moved } = unwrap(planEntry(book, sessions, entry, today()));
    const createdAt = now();
    const session: Session = {
      id: newId(),
      bookId: book.id,
      date,
      pages,
      note: trimmed(entry.note),
      createdAt,
      updatedAt: createdAt,
    };
    const updated = afterLogging(book, date, sessions);
    const changes: Change[] = [{ table: "sessions", after: session }, ...bookChange(book, updated)];
    if (moved) changes.push(movePages(moved, createdAt));
    // Moving pages leaves the book on the page it was, so that can't reach the end.
    const page = currentPage(book, sessions) + (moved ? 0 : pages);
    return {
      value: {
        book: updated,
        session,
        page,
        reachedEnd: !moved && page === book.totalPages,
        moved: moved?.session,
      },
      changes,
    };
  });
}

function movePages(moved: NonNullable<EntryPlan["moved"]>, updatedAt: string): Change {
  const { session, left } = moved;
  return { table: "sessions", before: session, after: { ...session, pages: left, updatedAt } };
}

export type EntryEdit = Omit<NewEntry, "bookId">;

export function updateEntry(id: string, edit: EntryEdit): Promise<Saved<EntryResult>> {
  return save(async () => {
    const before = await db.sessions.get(id);
    if (!before) throw new UserError("That entry has been deleted.");
    const book = await getBook(before.bookId);
    const all = await sessionsOf(book.id);
    const { pages, moved } = unwrap(planEdit(book, all, before, edit, today()));
    const updatedAt = now();
    const session: Session = {
      ...before,
      pages,
      date: edit.date,
      note: trimmed(edit.note),
      updatedAt,
    };
    const changes: Change[] = [{ table: "sessions", before, after: session }];
    if (moved) changes.push(movePages(moved, updatedAt));
    const edited = all.map((other) => {
      if (other.id === id) return session;
      return other.id === moved?.session.id ? { ...other, pages: moved.left } : other;
    });
    const updated = afterEntryChanged(book, before, all, edited);
    const page = currentPage(book, edited);
    const wasAtEnd = currentPage(book, all) === book.totalPages;
    return {
      value: {
        book: updated,
        session,
        page,
        reachedEnd: page === book.totalPages && !wasAtEnd && updated.status !== "finished",
        moved: moved?.session,
      },
      changes: [...changes, ...bookChange(book, updated)],
    };
  });
}

/** What a change to an entry did to its book beyond its pages, for telling the reader. */
export function describeBookEffect(before: Book | undefined, after: Book): string {
  if (before && before.status !== after.status && after.status === "reading") {
    return ` ${after.title} is ${before.status === "want" ? "now" : "back"} in Reading.`;
  }
  if (before?.finishedOn && after.finishedOn && before.finishedOn !== after.finishedOn) {
    return ` ${after.title} now finishes on ${formatDate(after.finishedOn)}.`;
  }
  return "";
}

export function deleteEntry(id: string): Promise<Saved<{ session: Session; book: Book }>> {
  return save(async () => {
    const before = await db.sessions.get(id);
    if (!before) throw new UserError("That entry has already been deleted.");
    const book = await getBook(before.bookId);
    const all = await sessionsOf(book.id);
    const others = all.filter((session) => session.id !== id);
    const updated = afterEntryChanged(book, before, all, others);
    return {
      value: { session: before, book: updated },
      changes: [{ table: "sessions", before }, ...bookChange(book, updated)],
    };
  });
}

// Quotes and thoughts

export interface PassageDetails {
  kind: PassageKind;
  text: string;
  /** Null when what was typed is not a whole number. */
  page?: number | null;
}

function checkPassage({ kind, text, page }: PassageDetails, book: Book, saved?: Passage) {
  const kept = text.trim();
  if (!kept) throw new UserError(`Enter the ${kind}.`);
  return { kind, text: kept, page: unwrap(checkPassagePage(book, page, saved?.page)) };
}

export function addPassage(
  details: PassageDetails & { bookId: string },
): Promise<Saved<Passage>> {
  return save(async () => {
    const book = await getBook(details.bookId);
    const createdAt = now();
    const passage: Passage = {
      id: newId(),
      bookId: book.id,
      ...checkPassage(details, book),
      createdAt,
      updatedAt: createdAt,
    };
    return { value: passage, changes: [{ table: "passages", after: passage }] };
  });
}

async function getPassage(id: string): Promise<Passage> {
  const passage = await db.passages.get(id);
  if (!passage) throw new UserError("That has already been deleted.");
  return passage;
}

export function updatePassage(id: string, details: PassageDetails): Promise<Saved<Passage>> {
  return save(async () => {
    const before = await getPassage(id);
    const checked = checkPassage(details, await getBook(before.bookId), before);
    const after: Passage = { ...before, ...checked, updatedAt: now() };
    return { value: after, changes: [{ table: "passages", before, after }] };
  });
}

export function deletePassage(id: string): Promise<Saved<Passage>> {
  return save(async () => {
    const before = await getPassage(id);
    return { value: before, changes: [{ table: "passages", before }] };
  });
}

// New words

export interface WordDetails {
  word: string;
  meaning?: string;
  /** Null when what was typed is not a whole number. */
  page?: number | null;
}

function checkWord({ word, meaning, page }: WordDetails, book: Book, saved?: Word) {
  const kept = word.trim();
  if (!kept) throw new UserError("Enter the word.");
  return { word: kept, meaning: trimmed(meaning), page: unwrap(checkPassagePage(book, page, saved?.page)) };
}

export function addWord(details: WordDetails & { bookId: string }): Promise<Saved<Word>> {
  return save(async () => {
    const book = await getBook(details.bookId);
    const createdAt = now();
    const word: Word = {
      id: newId(),
      bookId: book.id,
      ...checkWord(details, book),
      createdAt,
      updatedAt: createdAt,
    };
    return { value: word, changes: [{ table: "words", after: word }] };
  });
}

async function getWord(id: string): Promise<Word> {
  const word = await db.words.get(id);
  if (!word) throw new UserError("That word has already been deleted.");
  return word;
}

export function updateWord(id: string, details: WordDetails): Promise<Saved<Word>> {
  return save(async () => {
    const before = await getWord(id);
    const checked = checkWord(details, await getBook(before.bookId), before);
    const after: Word = { ...before, ...checked, updatedAt: now() };
    return { value: after, changes: [{ table: "words", before, after }] };
  });
}

export function deleteWord(id: string): Promise<Saved<Word>> {
  return save(async () => {
    const before = await getWord(id);
    return { value: before, changes: [{ table: "words", before }] };
  });
}

// Challenges

export interface ChallengeDetails {
  title: string;
  /** Null when what was typed is not a whole number. */
  target: number | null;
  bookIds: readonly string[];
}

async function checkChallenge({ title, target, bookIds }: ChallengeDetails) {
  const kept = title.trim();
  if (!kept) throw new UserError("Enter a name for the challenge.");
  if (!target) throw new UserError("Enter a whole number of books, 1 or more.");
  const found = await db.books.bulkGet([...new Set(bookIds)]);
  return { title: kept, target, bookIds: found.flatMap((book) => (book ? [book.id] : [])) };
}

export function addChallenge(details: ChallengeDetails): Promise<Saved<Challenge>> {
  return save(async () => {
    const createdAt = now();
    const challenge: Challenge = {
      id: newId(),
      ...(await checkChallenge(details)),
      createdAt,
      updatedAt: createdAt,
    };
    return { value: challenge, changes: [{ table: "challenges", after: challenge }] };
  });
}

async function getChallenge(id: string): Promise<Challenge> {
  const challenge = await db.challenges.get(id);
  if (!challenge) throw new UserError("That challenge has already been deleted.");
  return challenge;
}

export function updateChallenge(id: string, details: ChallengeDetails): Promise<Saved<Challenge>> {
  return save(async () => {
    const before = await getChallenge(id);
    const after: Challenge = { ...before, ...(await checkChallenge(details)), updatedAt: now() };
    return { value: after, changes: [{ table: "challenges", before, after }] };
  });
}

export function deleteChallenge(id: string): Promise<Saved<Challenge>> {
  return save(async () => {
    const before = await getChallenge(id);
    return { value: before, changes: [{ table: "challenges", before }] };
  });
}

// Goals, settings and backup

export async function setDailyGoal(pagesPerDay: number): Promise<void> {
  await db.transaction("rw", db.goals, db.sessions, async () => {
    const goals = await db.goals.toArray();
    const first = await db.sessions.orderBy("date").first();
    await db.goals.bulkPut(planGoalChange(goals, pagesPerDay, today(), first?.date));
  });
}

/** Sets this year's goal, which later years keep until it changes. Past years are left alone. */
export async function setBookGoal(books: number | undefined): Promise<void> {
  await db.transaction("rw", db.settings, async () => {
    const goals = (await db.settings.get("settings"))?.bookGoals;
    await updateSettings({ bookGoals: planBookGoalChange(goals, books, dateParts(today()).year) });
  });
}

export async function updateSettings(patch: Partial<Omit<Settings, "id">>): Promise<void> {
  await db.transaction("rw", db.settings, async () => {
    const current = (await db.settings.get("settings")) ?? DEFAULT_SETTINGS;
    await db.settings.put(compact({ ...current, ...patch }));
  });
}

export async function exportBackup(): Promise<BackupFile> {
  return createBackup(await readAll(), now());
}

/** Replaces everything in one transaction, so a failure part-way changes nothing. */
export async function importBackup({ data }: BackupFile): Promise<void> {
  await db.transaction("rw", db.tables, async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
    await db.books.bulkAdd(data.books);
    await db.sessions.bulkAdd(data.sessions);
    await db.passages.bulkAdd(data.passages);
    await db.words.bulkAdd(data.words);
    await db.challenges.bulkAdd(data.challenges);
    await db.goals.bulkAdd(data.goals);
    await db.settings.add(data.settings);
  });
  void requestPersistentStorage();
}

export async function deleteAllData(): Promise<void> {
  await db.transaction("rw", db.tables, async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
    await db.addDefaults();
  });
}
