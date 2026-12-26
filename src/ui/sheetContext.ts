import { createContext, use } from "react";
import type { Book, LocalDate, Passage, Session } from "../domain/types";
import type { Notice } from "./Toast";

export type SheetRequest =
  | { kind: "log"; bookId?: string; date?: LocalDate }
  | { kind: "entry"; session: Session }
  /** Edits `passage`, or adds one to the book. */
  | { kind: "passage"; bookId: string; passage?: Passage }
  /** `notice` is what to show if the reader decides not to finish the book yet. */
  | { kind: "finish"; book: Book; notice?: Notice }
  | { kind: "add-book" }
  | { kind: "edit-book"; book: Book }
  | { kind: "delete-book"; book: Book };

export interface Sheets {
  open: (sheet: SheetRequest) => void;
  close: () => void;
}

export const SheetsContext = createContext<Sheets | null>(null);

export function useSheets(): Sheets {
  const sheets = use(SheetsContext);
  if (!sheets) throw new Error("useSheets needs a SheetsProvider");
  return sheets;
}
