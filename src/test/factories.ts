import type { Book, LocalDate, Passage, Session } from "../domain/types";

const STAMP = "2026-01-01T09:00:00.000Z";
let next = 0;

export function makeBook(fields: Partial<Book> = {}): Book {
  next += 1;
  return {
    id: `book-${next}`,
    title: "Middlemarch",
    totalPages: 300,
    startPage: 0,
    status: "reading",
    colour: "moss",
    createdAt: STAMP,
    updatedAt: STAMP,
    ...fields,
  };
}

export function makeSession(date: LocalDate, pages: number, fields: Partial<Session> = {}): Session {
  next += 1;
  return {
    id: `session-${next}`,
    bookId: "book",
    date,
    pages,
    createdAt: STAMP,
    updatedAt: STAMP,
    ...fields,
  };
}

export function makePassage(fields: Partial<Passage> = {}): Passage {
  next += 1;
  return {
    id: `passage-${next}`,
    bookId: "book",
    kind: "quote",
    text: "It was a dark and stormy night",
    createdAt: STAMP,
    updatedAt: STAMP,
    ...fields,
  };
}
