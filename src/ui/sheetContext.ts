import { createContext, use } from "react";
import type { Book, Challenge, LocalDate, Passage, Session, Word } from "../domain/types";
import type { Notice } from "./Toast";

export type SheetRequest =
  | { kind: "log"; bookId?: string; date?: LocalDate }
  | { kind: "entry"; session: Session }
  /** Edits `passage`, or adds one to the book. */
  | { kind: "passage"; bookId: string; passage?: Passage }
  /** Edits `word`, or adds one to the book. */
  | { kind: "word"; bookId: string; word?: Word }
  | { kind: "challenge"; challenge?: Challenge }
  /** After logging: the page the book is now on, and what to show if it isn't finished yet. */
  | { kind: "finish"; book: Book; logged?: { page: number; notice: Notice } }
  | { kind: "finished"; book: Book; notice: Notice }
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
