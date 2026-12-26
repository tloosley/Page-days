import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "../App";
import { db } from "../db/db";
import { toLocalDate } from "../domain/dates";
import { makeBook, makeSession } from "../test/factories";

const today = toLocalDate(new Date());

describe("the library", () => {
  it("groups books by status and searches titles and authors", async () => {
    await db.books.bulkAdd([
      makeBook({ title: "Emma", author: "Jane Austen" }),
      makeBook({ title: "Piranesi", author: "Susanna Clarke", status: "want" }),
    ]);
    window.location.hash = "#/library";
    const user = userEvent.setup();
    render(<App />);
    expect(within(await screen.findByRole("region", { name: /^Reading/ })).getByText("Emma")).toBeVisible();
    expect(within(screen.getByRole("region", { name: /^Want to read/ })).getByText("Piranesi")).toBeVisible();

    await user.type(screen.getByLabelText("Search by title or author"), "austen");
    expect(screen.getByText("Emma")).toBeVisible();
    expect(screen.queryByText("Piranesi")).toBeNull();
    await user.type(screen.getByLabelText("Search by title or author"), "x");
    expect(screen.getByText("No books match your search.")).toBeVisible();
  });
});

describe("a book's page", () => {
  async function openBook(fields = {}) {
    const book = makeBook({ title: "Emma", ...fields });
    await db.books.add(book);
    await db.sessions.bulkAdd([
      makeSession(today, 5, { bookId: book.id }),
      makeSession(today, 6, { bookId: book.id }),
    ]);
    window.location.hash = `#/books/${book.id}`;
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("heading", { level: 1, name: "Emma" });
    return { book, user };
  }

  it("says how many sessions go with a deleted book, and offers to abandon it instead", async () => {
    const { book, user } = await openBook();
    await user.click(screen.getByRole("button", { name: "Delete book" }));
    const sheet = within(screen.getByRole("dialog", { name: "Delete this book?" }));
    expect(sheet.getByText(/2 reading sessions/)).toBeInTheDocument();
    await user.click(sheet.getByRole("button", { name: "Mark as abandoned" }));
    await waitFor(() => expect(screen.getByLabelText("Status")).toHaveValue("abandoned"));
    expect(screen.queryByRole("button", { name: "Log reading" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Delete book" }));
    await user.click(screen.getByRole("button", { name: "Delete book and 2 sessions" }));
    await screen.findByRole("heading", { level: 1, name: "Library" });
    expect(await db.sessions.count()).toBe(0);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(async () => expect(await db.sessions.count()).toBe(2));
    expect(await db.books.get(book.id)).toBeDefined();
  });

  it("explains why a page count that is too small is refused", async () => {
    const { user } = await openBook();
    await user.click(screen.getByRole("button", { name: "Edit book" }));
    const total = screen.getByLabelText("Total pages");
    await user.clear(total);
    await user.type(total, "10");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText(/reaches page 11, which is past 10/)).toBeInTheDocument();
  });

  it("opens the new record after 'Read again'", async () => {
    const { user } = await openBook({ status: "finished", finishedOn: today });
    await user.click(screen.getByRole("button", { name: "Read again" }));
    expect(await screen.findByText("Nothing logged for this book yet.")).toBeInTheDocument();
    expect(await db.books.count()).toBe(2);
  });
});
