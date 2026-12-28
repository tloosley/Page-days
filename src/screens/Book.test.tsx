import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "../App";
import { addEntry, updateBook } from "../db/actions";
import { db } from "../db/db";
import { addDays, formatDate, toLocalDate } from "../domain/dates";
import { pagesPerDay } from "../domain/reading";
import { makeBook, makeSession } from "../test/factories";

const today = toLocalDate(new Date());

describe("a book's graph of pages per day", () => {
  it("fills the gaps and adds up a day's entries", () => {
    const sessions = [makeSession("2026-03-01", 5), makeSession("2026-03-03", 2), makeSession("2026-03-03", 4)];
    expect(pagesPerDay(sessions, "2026-03-04").map((day) => day.pages)).toEqual([5, 0, 6, 0]);
    expect(pagesPerDay(sessions)).toHaveLength(3);
    expect(pagesPerDay([])).toEqual([]);
  });

  it("is on the book's page", async () => {
    const book = makeBook({ title: "Emma" });
    await db.books.add(book);
    await db.sessions.add(makeSession(addDays(today, -2), 7, { bookId: book.id }));
    window.location.hash = `#/books/${book.id}`;
    render(<App />);
    const graph = within(await screen.findByRole("group", { name: /^Graph of reading/ }));
    expect(graph.getByText(`${formatDate(addDays(today, -2))}: 7 pages`)).toBeInTheDocument();
    expect(screen.getByText("Read on 1 of 3 days. Best day: 7 pages.")).toBeVisible();

    await userEvent.click(screen.getByRole("radio", { name: "% of book" }));
    expect(graph.getByText(`${formatDate(addDays(today, -2))}: 2.3% of the book`)).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("adds up progress from the starting page, and stays level on days off", async () => {
    const book = makeBook({ title: "Emma", totalPages: 200, startPage: 20 });
    await db.books.add(book);
    await db.sessions.bulkAdd([
      makeSession(addDays(today, -3), 30, { bookId: book.id }),
      makeSession(addDays(today, -1), 50, { bookId: book.id }),
    ]);
    window.location.hash = `#/books/${book.id}`;
    const { container } = render(<App />);
    await userEvent.click(await screen.findByRole("radio", { name: "% of book" }));
    expect(screen.getByText("Read on 2 of 4 days. 50% of the book so far.")).toBeVisible();
    expect(screen.getByText(`${formatDate(addDays(today, -3))}: 25% of the book`)).toBeInTheDocument();
    expect(screen.getByText(`${formatDate(addDays(today, -1))}: 50% of the book`)).toBeInTheDocument();
    const heights = container
      .querySelector("polyline")
      ?.getAttribute("points")
      ?.split(" ")
      .map((point) => Number(point.split(",")[1]));
    // From 10%: up to 25%, level, up to 50%, level.
    const [start = 0, first = 0, off, second = 0, last] = heights ?? [];
    expect(first).toBeLessThan(start);
    expect(off).toBe(first);
    expect(second).toBeLessThan(first);
    expect(last).toBe(second);
  });
});

describe("a cleared start date", () => {
  it("goes back to the first entry, so the book can still be edited", async () => {
    const earlier = addDays(today, -10);
    const book = makeBook({ startedOn: undefined });
    await db.books.add(book);
    await db.sessions.add(makeSession(earlier, 5, { bookId: book.id }));
    await addEntry({ bookId: book.id, date: today, mode: "pages", amount: 5 });
    const saved = await db.books.get(book.id);
    expect(saved?.startedOn).toBe(earlier);
    if (saved) await expect(updateBook(book.id, { ...saved, notes: "Good" })).resolves.toBeDefined();
  });
});

describe("Undo and the finish sheet", () => {
  it("does not report a failure after a double tap", async () => {
    const book = makeBook({ title: "Emma" });
    await db.books.add(book);
    await db.sessions.add(makeSession(today, 5, { bookId: book.id }));
    window.location.hash = `#/books/${book.id}`;
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: /^Delete 5 pages/ }));
    const undo = await screen.findByRole("button", { name: "Undo" });
    fireEvent.click(undo);
    fireEvent.click(undo);
    expect(await screen.findByText("Undone.")).toBeVisible();
    await waitFor(async () => expect(await db.sessions.count()).toBe(1));
    expect(screen.queryByText(/Can’t undo/)).toBeNull();
  });

  it("keeps a chosen rating when the backdrop is tapped", async () => {
    const book = makeBook({ title: "Emma" });
    await db.books.add(book);
    window.location.hash = `#/books/${book.id}`;
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(await screen.findByLabelText("Status"), "finished");
    const sheet = screen.getByRole("dialog", { name: "Mark as finished?" });
    await user.click(within(sheet).getByRole("button", { name: /^4 / }));
    fireEvent.click(sheet);
    expect(screen.getByRole("dialog", { name: "Mark as finished?" })).toBeInTheDocument();
  });
});
