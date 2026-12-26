import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { db } from "../db/db";
import { makeBook, makeSession } from "../test/factories";

const TODAY = "2026-12-26";
const user = userEvent.setup();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T12:00:00`) });
});
afterEach(() => {
  vi.useRealTimers();
  window.location.hash = "";
});

async function addBook(title: string, pages: number, fields: Parameters<typeof makeBook>[0] = {}) {
  const book = makeBook({ title, ...fields });
  await db.books.add(book);
  if (pages) await db.sessions.add(makeSession("2026-12-24", pages, { bookId: book.id }));
  return book;
}
const log = async () => user.click(await screen.findByRole("button", { name: "Log reading" }));
const dialog = async (name: string) => within(await screen.findByRole("dialog", { name }));
const click = (name: string) => user.click(screen.getByRole("button", { name }));
const tick = () => user.click(screen.getByRole("checkbox", { name: "I finished the book" }));
const amount = (label = "Page number") => screen.getByLabelText(label);

describe("I finished the book", () => {
  it("finishes a book before its last page, celebrates it, and can be undone", async () => {
    await addBook("Persuasion", 0, { status: "finished", finishedOn: "2026-03-01" });
    await db.settings.put({ id: "settings", theme: "system", bookGoals: [{ fromYear: 2026, books: 12 }] });
    const book = await addBook("Emma", 280);
    render(<App />);
    await log();
    await user.type(amount(), "288");
    await tick();
    expect(amount()).toHaveValue("288");
    await click("Save");
    const finish = await dialog("Mark as finished?");
    expect(finish.getByText(/^You’re on page 288 of 300 of Emma\./)).toBeInTheDocument();
    await user.click(finish.getByRole("button", { name: "4 out of 5" }));
    await user.click(finish.getByRole("button", { name: "And a half" }));
    await user.click(finish.getByRole("button", { name: "Mark as finished" }));

    const finished = await dialog("Finished");
    expect(finished.getByText("4½ out of 5")).toBeInTheDocument();
    expect(await finished.findByText(/You read 288 pages on 2 days\. That’s 2 of 12 books for 2026\./)).toBeInTheDocument();
    expect(await db.books.get(book.id)).toMatchObject({ status: "finished", finishedOn: TODAY, rating: 4.5 });
    expect(finished.getByRole("button", { name: "Done" })).toHaveFocus();
    await click("Done");
    expect(screen.getByText("Finished Emma.")).toBeInTheDocument();
    await click("Undo");
    await waitFor(async () => expect((await db.books.get(book.id))?.status).toBe("reading"));
  });

  it("fills in the last page when no number was typed, and takes it out again", async () => {
    await addBook("Emma", 280);
    render(<App />);
    await log();
    await tick();
    expect(amount()).toHaveValue("300");
    await user.click(screen.getByRole("radio", { name: "Pages read" }));
    expect(amount("Number of pages")).toHaveValue("20");
    await tick();
    expect(amount("Number of pages")).toHaveValue("");
  });

  it("is not offered before a later entry", async () => {
    await addBook("Emma", 280);
    render(<App />);
    await log();
    await user.clear(screen.getByLabelText("Date"));
    await user.type(screen.getByLabelText("Date"), "2026-12-20");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});

describe("choosing what to log", () => {
  it("offers to finish a book that is on its last page", async () => {
    await addBook("Emma", 300);
    render(<App />);
    await log();
    const sheet = await dialog("Log reading");
    await user.click(sheet.getByRole("button", { name: "Mark as finished" }));
    expect((await dialog("Mark as finished?")).getByText("You’ve reached the last page of Emma.")).toBeInTheDocument();
  });

  it("says when logging moves a paused book back to Reading", async () => {
    await addBook("Emma", 20, { status: "paused" });
    render(<App />);
    await log();
    await user.type(amount(), "30{Enter}");
    expect(await screen.findByText("Saved 10 pages. Emma is back in Reading.")).toBeInTheDocument();
  });

  it("offers 'Read again' only for a book that is over", async () => {
    const reading = await addBook("Emma", 20);
    const finished = await addBook("Dune", 0, { status: "finished", finishedOn: "2026-03-01" });
    window.location.hash = `#/books/${reading.id}`;
    const view = render(<App />);
    await screen.findByRole("button", { name: "Edit book" });
    expect(screen.queryByRole("button", { name: "Read again" })).toBeNull();
    view.unmount();
    window.location.hash = `#/books/${finished.id}`;
    render(<App />);
    expect(await screen.findByRole("button", { name: "Read again" })).toBeInTheDocument();
  });
});

describe("a wrong page number", () => {
  it("leads from the log sheet to the last entry, and shows the pages reached", async () => {
    const book = await addBook("Emma", 214);
    render(<App />);
    await log();
    await user.type(amount(), "124{Enter}");
    await screen.findByText("Enter a page after 214, the page you are on now.");
    await click("Correct your last entry");
    const sheet = await dialog("Edit entry");
    const page = sheet.getByLabelText("Page number");
    expect(page).toHaveValue("214");
    await user.clear(page);
    await user.type(page, "124");
    expect(sheet.getByText("That’s 124 pages, from page 0.")).toBeInTheDocument();
    await user.click(sheet.getByRole("button", { name: "Save changes" }));
    await screen.findByText("Entry updated.");
    await user.click(screen.getByRole("link", { name: "Emma" }));
    expect(await screen.findByText("124 pages, to page 124")).toBeInTheDocument();
    expect((await db.sessions.where("bookId").equals(book.id).toArray()).map(({ pages }) => pages)).toEqual([124]);
  });

  it("keeps the pages when only the date changes", async () => {
    const book = await addBook("Emma", 10);
    const last = makeSession("2026-12-26", 20, { bookId: book.id });
    await db.sessions.add(last);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: /^Edit 20 pages/ }));
    expect(amount()).toHaveValue("30");
    await user.clear(screen.getByLabelText("Date"));
    await user.type(screen.getByLabelText("Date"), "2026-12-20");
    expect(amount()).toHaveValue("20");
    await click("Save changes");
    await waitFor(async () =>
      expect(await db.sessions.get(last.id)).toMatchObject({ date: "2026-12-20", pages: 20 }),
    );
  });
});
