import { useMemo, useState, type ReactNode } from "react";
import { BookSheet } from "./BookForm";
import { ChallengeSheet } from "./ChallengeSheet";
import { DeleteBookSheet } from "./DeleteBookSheet";
import { EntrySheet } from "./EntrySheet";
import { FinishedSheet } from "./FinishedSheet";
import { FinishSheet } from "./FinishSheet";
import { LogSheet } from "./LogSheet";
import { PassageSheet } from "./PassageSheet";
import { SheetsContext, type SheetRequest } from "./sheetContext";
import { WordSheet } from "./WordSheet";

/** Shows one sheet at a time, over whichever screen asked for it. */
export function SheetsProvider({ children }: { children: ReactNode }) {
  const [sheet, setSheet] = useState<SheetRequest | null>(null);
  const sheets = useMemo(() => ({ open: setSheet, close: () => setSheet(null) }), []);
  return (
    <SheetsContext value={sheets}>
      {children}
      {sheet && <CurrentSheet sheet={sheet} />}
    </SheetsContext>
  );
}

function CurrentSheet({ sheet }: { sheet: SheetRequest }) {
  switch (sheet.kind) {
    case "log":
      return <LogSheet bookId={sheet.bookId} date={sheet.date} />;
    case "entry":
      return <EntrySheet session={sheet.session} />;
    case "passage":
      return <PassageSheet bookId={sheet.bookId} passage={sheet.passage} />;
    case "word":
      return <WordSheet bookId={sheet.bookId} saved={sheet.word} />;
    case "challenge":
      return <ChallengeSheet challenge={sheet.challenge} />;
    case "finish":
      return <FinishSheet book={sheet.book} logged={sheet.logged} />;
    case "finished":
      return <FinishedSheet book={sheet.book} notice={sheet.notice} />;
    case "add-book":
      return <BookSheet />;
    case "edit-book":
      return <BookSheet book={sheet.book} />;
    case "delete-book":
      return <DeleteBookSheet book={sheet.book} />;
  }
}
