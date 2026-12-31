import { useLiveQuery } from "dexie-react-hooks";
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";
import { readAll } from "../db/db";
import { sessionsByBook } from "../domain/books";
import { earliestDate } from "../domain/progress";
import { pagesByDate } from "../domain/reading";
import type { AppData, Book, LocalDate, Passage, Session, Word } from "../domain/types";
import { useApplyTheme } from "./theme";
import { useToday } from "./useToday";

interface AppDataContext extends AppData {
  today: LocalDate;
  sessionsByBook: ReadonlyMap<string, Session[]>;
  pagesByDate: ReadonlyMap<LocalDate, number>;
  earliestEntry: LocalDate | undefined;
}

const Context = createContext<AppDataContext | null>(null);

/** Keeps all the data in memory, live from the database. Read errors reach the error boundary. */
export function AppDataProvider({ children }: { children: ReactNode }) {
  const data = useLiveQuery(readAll);
  const today = useToday();
  const value = useMemo(
    () =>
      data && {
        ...data,
        today,
        sessionsByBook: sessionsByBook(data.sessions),
        pagesByDate: pagesByDate(data.sessions),
        earliestEntry: earliestDate(data.sessions),
      },
    [data, today],
  );
  if (!value) return <Opening />;
  return (
    <Context value={value}>
      <ThemeFromSettings />
      {children}
    </Context>
  );
}

function ThemeFromSettings() {
  useApplyTheme(useAppData().settings.theme);
  return null;
}

/** Opening takes a moment, so this says something only if it seems to be stuck. */
function Opening() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 3000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <p role="status" className="mx-auto max-w-md p-6 text-center text-muted">
      {slow && "Still opening your books. If this doesn’t finish, close Page Days completely and open it again."}
    </p>
  );
}

export function useAppData(): AppDataContext {
  const value = use(Context);
  if (!value) throw new Error("useAppData needs an AppDataProvider");
  return value;
}

export function useBook(id: string | undefined): {
  book?: Book;
  sessions: Session[];
  passages: Passage[];
  words: Word[];
} {
  const data = useAppData();
  return {
    book: data.books.find((book) => book.id === id),
    sessions: data.sessionsByBook.get(id ?? "") ?? [],
    passages: data.passages.filter((passage) => passage.bookId === id),
    words: data.words.filter((word) => word.bookId === id),
  };
}
