import {
  BOOK_STATUSES,
  THEMES,
  type AppData,
  type Book,
  type BookStatus,
  type Goal,
  type LocalDate,
  type Rating,
  type Session,
  type Settings,
  type Theme,
} from "./types";
import { isBookColour } from "./books";
import { addDays, daysBetween, isLocalDate, toLocalDate } from "./dates";
import { EARLIEST_ENTRY_DATE, sumPages } from "./progress";
import { earliestDate } from "./reading";
import { formatNumber } from "./text";

export const BACKUP_APP = "page-days";
export const BACKUP_VERSION = 1;
export const BACKUP_REMINDER_DAYS = 30;

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  data: AppData;
}

export function createBackup(data: AppData, exportedAt: string): BackupFile {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt,
    data: { ...data, settings: { ...data.settings, lastBackupAt: exportedAt } },
  };
}

export interface BackupSummary {
  books: number;
  sessions: number;
  pages: number;
  firstDate?: LocalDate;
  lastDate?: LocalDate;
}

export function summarise(data: Pick<AppData, "books" | "sessions">): BackupSummary {
  let lastDate: LocalDate | undefined;
  for (const { date } of data.sessions) if (!lastDate || date > lastDate) lastDate = date;
  return {
    books: data.books.length,
    sessions: data.sessions.length,
    pages: sumPages(data.sessions),
    firstDate: earliestDate(data.sessions),
    lastDate,
  };
}

export function isBackupDue(
  data: Pick<AppData, "books" | "sessions" | "settings">,
  today: LocalDate,
): boolean {
  if (data.books.length === 0 && data.sessions.length === 0) return false;
  const last = data.settings.lastBackupAt;
  return !last || daysBetween(toLocalDate(new Date(last)), today) > BACKUP_REMINDER_DAYS;
}

export type ParsedBackup = { ok: true; backup: BackupFile } | { ok: false; errors: string[] };

type Fields = Record<string, unknown>;

/** Collects every problem in a file, so that a bad file can be explained rather than just refused. */
class Reader {
  readonly errors: string[] = [];

  error(where: string, problem: string): void {
    this.errors.push(`${where}: ${problem}`);
  }

  object(value: unknown, where: string): Fields | null {
    if (typeof value === "object" && value !== null && !Array.isArray(value)) return value as Fields;
    this.error(where, "is missing or is not an object");
    return null;
  }

  list(value: unknown, where: string): unknown[] {
    if (Array.isArray(value)) return value as unknown[];
    this.error(where, "is missing or is not a list");
    return [];
  }

  text(fields: Fields, key: string, where: string): string {
    const value = fields[key];
    if (typeof value === "string" && value.trim() !== "") return value;
    this.error(where, `“${key}” must be text`);
    return "";
  }

  optionalText(fields: Fields, key: string, where: string): string | undefined {
    const value = fields[key];
    if (value === undefined || typeof value === "string") return value;
    this.error(where, `“${key}” must be text`);
    return undefined;
  }

  integer(fields: Fields, key: string, where: string, min: number): number {
    const value = fields[key];
    if (typeof value === "number" && Number.isSafeInteger(value) && value >= min) return value;
    this.error(where, `“${key}” must be a whole number, ${min} or more`);
    return min;
  }

  date(fields: Fields, key: string, where: string, latest?: LocalDate): LocalDate {
    const value = fields[key];
    if (!isLocalDate(value)) {
      this.error(where, `“${key}” must be a date such as 2026-12-25`);
      return "";
    }
    if (latest && value > latest) this.error(where, `“${key}” is in the future`);
    return value;
  }

  optionalDate(fields: Fields, key: string, where: string, latest: LocalDate): LocalDate | undefined {
    return fields[key] === undefined ? undefined : this.date(fields, key, where, latest);
  }

  timestamp(fields: Fields, key: string, where: string): string {
    const value = fields[key];
    if (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}T/.test(value) &&
      !Number.isNaN(Date.parse(value))
    ) {
      return value;
    }
    this.error(where, `“${key}” must be a timestamp`);
    return "";
  }

  oneOf<T>(fields: Fields, key: string, where: string, allowed: readonly T[]): T {
    const value = fields[key] as T;
    if (!allowed.includes(value)) this.error(where, `“${key}” has an unknown value`);
    return value;
  }
}

/** Drops keys set to undefined, so that data compares and serialises cleanly. */
export function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T;
}

/** Validates a whole backup file. Nothing is accepted unless all of it is valid. */
export function parseBackup(text: string, today: LocalDate): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["This is not a JSON file."] };
  }
  if (typeof raw !== "object" || raw === null || (raw as Fields).app !== BACKUP_APP) {
    return { ok: false, errors: ["This is not a Page Days backup."] };
  }
  const file = raw as Fields;
  if (file.version !== BACKUP_VERSION) {
    return {
      ok: false,
      errors: ["This backup was made by a different version of Page Days that this one cannot read."],
    };
  }

  const read = new Reader();
  // A backup made in a time zone further east can legitimately be a day ahead.
  const latest = addDays(today, 1);
  const exportedAt = read.timestamp(file, "exportedAt", "File");
  const data = read.object(file.data, "Data") ?? {};

  const books = read.list(data.books, "Books").flatMap((value, index): Book[] => {
    const where = `Book ${index + 1}`;
    const fields = read.object(value, where);
    if (!fields) return [];
    const book: Book = {
      id: read.text(fields, "id", where),
      title: read.text(fields, "title", where),
      author: read.optionalText(fields, "author", where),
      totalPages: read.integer(fields, "totalPages", where, 1),
      startPage: read.integer(fields, "startPage", where, 0),
      status: read.oneOf<BookStatus>(fields, "status", where, BOOK_STATUSES),
      colour: read.text(fields, "colour", where),
      startedOn: read.optionalDate(fields, "startedOn", where, latest),
      finishedOn: read.optionalDate(fields, "finishedOn", where, latest),
      rating:
        fields.rating === undefined
          ? undefined
          : read.oneOf<Rating>(fields, "rating", where, [1, 2, 3, 4, 5]),
      notes: read.optionalText(fields, "notes", where),
      createdAt: read.timestamp(fields, "createdAt", where),
      updatedAt: read.timestamp(fields, "updatedAt", where),
    };
    if (book.colour && !isBookColour(book.colour)) read.error(where, "“colour” has an unknown value");
    if (book.startPage >= book.totalPages) read.error(where, "“startPage” must be before “totalPages”");
    return [compact(book)];
  });

  const sessions = read.list(data.sessions, "Entries").flatMap((value, index): Session[] => {
    const where = `Entry ${index + 1}`;
    const fields = read.object(value, where);
    if (!fields) return [];
    if (isLocalDate(fields.date) && fields.date < EARLIEST_ENTRY_DATE) {
      read.error(where, "“date” is before 2000");
    }
    return [
      compact<Session>({
        id: read.text(fields, "id", where),
        bookId: read.text(fields, "bookId", where),
        date: read.date(fields, "date", where, latest),
        pages: read.integer(fields, "pages", where, 1),
        note: read.optionalText(fields, "note", where),
        createdAt: read.timestamp(fields, "createdAt", where),
        updatedAt: read.timestamp(fields, "updatedAt", where),
      }),
    ];
  });

  const goals = read.list(data.goals, "Goals").flatMap((value, index): Goal[] => {
    const where = `Goal ${index + 1}`;
    const fields = read.object(value, where);
    if (!fields) return [];
    return [
      {
        effectiveFrom: read.date(fields, "effectiveFrom", where, latest),
        pagesPerDay: read.integer(fields, "pagesPerDay", where, 1),
      },
    ];
  });

  const settingsFields = read.object(data.settings, "Settings");
  const settings: Settings = compact({
    id: "settings",
    theme: settingsFields ? read.oneOf<Theme>(settingsFields, "theme", "Settings", THEMES) : "system",
    yearlyBookGoal:
      settingsFields?.yearlyBookGoal === undefined
        ? undefined
        : read.integer(settingsFields, "yearlyBookGoal", "Settings", 1),
    lastBackupAt:
      settingsFields?.lastBackupAt === undefined
        ? undefined
        : read.timestamp(settingsFields, "lastBackupAt", "Settings"),
  });

  reportDuplicates(read, "Books", books.map((book) => book.id));
  reportDuplicates(read, "Entries", sessions.map((session) => session.id));
  reportDuplicates(read, "Goals", goals.map((goal) => goal.effectiveFrom));

  const pagesLeft = new Map(books.map((book) => [book.id, book.totalPages - book.startPage]));
  sessions.forEach((session, index) => {
    const left = pagesLeft.get(session.bookId);
    if (left === undefined) read.error(`Entry ${index + 1}`, "belongs to a book that is not in the file");
    else pagesLeft.set(session.bookId, left - session.pages);
  });
  books.forEach((book, index) => {
    if ((pagesLeft.get(book.id) ?? 0) < 0) {
      read.error(`Book ${index + 1}`, `its entries go past the last page, ${formatNumber(book.totalPages)}`);
    }
  });

  if (read.errors.length > 0) return { ok: false, errors: read.errors };
  return {
    ok: true,
    backup: { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt, data: { books, sessions, goals, settings } },
  };
}

function reportDuplicates(read: Reader, where: string, keys: readonly string[]): void {
  if (new Set(keys).size !== keys.length) read.error(where, "contains the same record more than once");
}
