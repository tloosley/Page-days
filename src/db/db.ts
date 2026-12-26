import Dexie, { type EntityTable } from "dexie";
import { toLocalDate } from "../domain/dates";
import { fromUndatedBookGoal } from "../domain/goals";
import {
  DEFAULT_PAGES_PER_DAY,
  DEFAULT_SETTINGS,
  type AppData,
  type Book,
  type Goal,
  type Passage,
  type Session,
  type Settings,
} from "../domain/types";

class PageDaysDb extends Dexie {
  books!: EntityTable<Book, "id">;
  sessions!: EntityTable<Session, "id">;
  passages!: EntityTable<Passage, "id">;
  goals!: EntityTable<Goal, "effectiveFrom">;
  settings!: EntityTable<Settings, "id">;

  constructor() {
    super("page-days");
    this.version(1).stores({
      books: "id, status",
      sessions: "id, bookId, date",
      goals: "effectiveFrom",
      settings: "id",
    });
    // Tables that are not mentioned stay as they are.
    this.version(2).stores({ passages: "id, bookId" });
    // Yearly goals now keep their year, so that past years can show the goal they had.
    this.version(3).upgrade((transaction) =>
      transaction
        .table<Settings & { yearlyBookGoal?: number }>("settings")
        .toCollection()
        .modify((settings) => {
          const goals = fromUndatedBookGoal(settings.yearlyBookGoal);
          if (goals) settings.bookGoals = goals;
          delete settings.yearlyBookGoal;
        }),
    );
    // Runs once, in the transaction that creates the database.
    this.on("populate", () => this.addDefaults());
  }

  async addDefaults(): Promise<void> {
    await this.goals.add({
      effectiveFrom: toLocalDate(new Date()),
      pagesPerDay: DEFAULT_PAGES_PER_DAY,
    });
    await this.settings.add(DEFAULT_SETTINGS);
  }
}

export const db = new PageDaysDb();

export function readAll(): Promise<AppData> {
  return db.transaction("r", db.books, db.sessions, db.passages, db.goals, db.settings, async () => {
    const books = await db.books.toArray();
    const bookIds = new Set(books.map((book) => book.id));
    return {
      books,
      sessions: await db.sessions.toArray(),
      // A tab still running the first release can delete a book without its passages. They must
      // not reach a backup, because a file with records for a missing book can't be imported.
      passages: (await db.passages.toArray()).filter((passage) => bookIds.has(passage.bookId)),
      goals: await db.goals.toArray(),
      settings: (await db.settings.get("settings")) ?? DEFAULT_SETTINGS,
    };
  });
}
