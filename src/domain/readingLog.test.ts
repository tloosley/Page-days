import { describe, expect, it } from "vitest";
import { makeBook, makeSession } from "../test/factories";
import { sessionsByBook } from "./books";
import { readingLogCsv } from "./readingLog";

describe("the reading log as a spreadsheet", () => {
  it("lists every entry in date order with the page it reached", () => {
    const emma = makeBook({ title: "Emma", author: "Austen, Jane", totalPages: 400, startPage: 100 });
    const it = makeBook({ title: 'The "It" Girl', totalPages: 90 });
    const sessions = [
      makeSession("2026-03-02", 5, { bookId: emma.id, note: "- loved it\nreally" }),
      makeSession("2026-03-01", 20, { bookId: emma.id }),
      makeSession("2026-03-03", 9, { bookId: it.id, note: "Café" }),
    ];
    expect(readingLogCsv([it, emma], sessionsByBook(sessions))).toBe(
      "\uFEFFDate,Title,Author,Pages read,Page reached,Total pages,Note\r\n" +
        '2026-03-01,Emma,"Austen, Jane",20,120,400,\r\n' +
        '2026-03-02,Emma,"Austen, Jane",5,125,400," - loved it\nreally"\r\n' +
        '2026-03-03,"The ""It"" Girl",,9,9,90,Café\r\n',
    );
  });
});
