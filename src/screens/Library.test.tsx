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

  it("stands books being read and finished on shelves, and lists search results in detail", async () => {
    const reading = makeBook({ title: "Emma", author: "Jane Austen" });
    const finished = makeBook({ title: "Dune", status: "finished", finishedOn: "2026-03-01", rating: 4.5 });
    await db.books.bulkAdd([reading, finished]);
    await db.sessions.add(makeSession(today, 30, { bookId: reading.id }));
    window.location.hash = "#/library";
    const user = userEvent.setup();
    render(<App />);
    const shelf = within(await screen.findByRole("list", { name: "Reading 1" }));
    expect(shelf.getByRole("link", { name: /^Emma ?Jane Austen ?, page 30 of 300, ?10%$/ })).toBeVisible();
    const spine = within(screen.getByRole("list", { name: "Finished 1" })).getByRole("link");
    expect(spine).toHaveAccessibleName(/^Dune ?, finished 1 Mar 2026, 4½ out of 5$/);

    await user.type(screen.getByLabelText("Search by title or author"), "dune");
    expect(screen.getByText("Finished 1 Mar 2026 · 4½ out of 5")).toBeVisible();
    await user.clear(screen.getByLabelText("Search by title or author"));
    await user.click(screen.getByRole("link", { name: /^Dune/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "Dune" })).toBeVisible();
  });
});

describe("sorting and filtering the library", () => {
  it("orders the shelf, shows only well-rated books, and remembers both", async () => {
    const finished = (title: string, author: string, day: string, rating?: 3 | 4.5 | 5) =>
      makeBook({ title, author, status: "finished", finishedOn: `2026-03-${day}`, rating });
    await db.books.bulkAdd([
      finished("The Waves", "Virginia Woolf", "01", 5),
      finished("Emma", "Jane Austen", "02", 3),
      finished("Persuasion", "Jane Austen", "03"),
      finished("Dune", "Frank Herbert", "04", 4.5),
    ]);
    window.location.hash = "#/library";
    const user = userEvent.setup();
    const view = render(<App />);
    const order = () =>
      within(screen.getByRole("region", { name: /^Finished/ }))
        .getAllByRole("link")
        .map((link) => /Waves|Emma|Persuasion|Dune/.exec(link.textContent)?.[0]);
    const sort = await screen.findByLabelText("Sort by");
    expect(order()).toEqual(["Dune", "Persuasion", "Emma", "Waves"]);
    await user.selectOptions(sort, "Oldest");
    expect(order()).toEqual(["Waves", "Emma", "Persuasion", "Dune"]);
    await user.selectOptions(sort, "Top rated");
    expect(order()).toEqual(["Waves", "Dune", "Emma", "Persuasion"]);
    await user.selectOptions(sort, "Title");
    expect(order()).toEqual(["Dune", "Emma", "Persuasion", "Waves"]);
    await user.selectOptions(sort, "Author");
    expect(order()).toEqual(["Emma", "Persuasion", "Dune", "Waves"]);
    await user.selectOptions(screen.getByLabelText("Show"), "4+ stars");
    expect(order()).toEqual(["Dune", "Waves"]);
    expect(screen.getByText("Showing 2 of 4 books.")).toBeVisible();

    view.unmount();
    render(<App />);
    expect(await screen.findByLabelText("Sort by")).toHaveValue("author");
    expect(order()).toEqual(["Dune", "Waves"]);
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

  it("shows no progress for a finished book that has no entries", async () => {
    const book = makeBook({ title: "Persuasion", status: "finished", finishedOn: today });
    await db.books.add(book);
    window.location.hash = `#/books/${book.id}`;
    render(<App />);
    expect(await screen.findByText("300 pages")).toBeInTheDocument();
    expect(screen.queryByText(/Page 0 of/)).toBeNull();
  });

  it("says so when deleting an entry reopens a finished book", async () => {
    const { user } = await openBook({ status: "finished", finishedOn: today, totalPages: 11 });
    await user.click(screen.getAllByRole("button", { name: /^Delete \d pages/ })[0] as HTMLElement);
    expect(await screen.findByText(/Emma is back in Reading\./)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Status")).toHaveValue("reading"));
  });

  it("opens the new record after 'Read again'", async () => {
    const { user } = await openBook({ status: "finished", finishedOn: today });
    await user.click(screen.getByRole("button", { name: "Read again" }));
    expect(await screen.findByText("Nothing logged for this book yet.")).toBeInTheDocument();
    expect(await db.books.count()).toBe(2);
  });
});
