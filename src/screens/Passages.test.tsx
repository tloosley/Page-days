import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "../App";
import { updateSettings } from "../db/actions";
import { db, readAll } from "../db/db";
import { createBackup } from "../domain/backup";
import type { Passage } from "../domain/types";
import { makeBook, makePassage } from "../test/factories";

async function open(hash: string, { on = true, passages = [] as Partial<Passage>[] } = {}) {
  await db.books.add(makeBook({ id: "emma", title: "Emma", author: "Jane Austen", totalPages: 300 }));
  await db.passages.bulkAdd(passages.map((fields) => makePassage({ bookId: "emma", ...fields })));
  if (on) await updateSettings({ showPassages: true });
  window.location.hash = hash;
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { level: 1 });
  return user;
}

describe("quotes and thoughts turned off", () => {
  it("leaves no trace, and sends its search page to the library", async () => {
    const user = await open("#/passages", { on: false, passages: [{ text: "Hidden" }] });
    expect(await screen.findByRole("heading", { level: 1, name: "Library" })).toBeInTheDocument();
    expect(screen.queryByText(/quote|thought/i)).toBeNull();
    await user.click(screen.getByRole("link", { name: /Emma/ }));
    await screen.findByRole("heading", { level: 1, name: "Emma" });
    expect(screen.queryByText(/quote|thought|Hidden/i)).toBeNull();
  });

  it("still says how many go with a deleted book, and undo restores them", async () => {
    const user = await open("#/books/emma", { on: false, passages: [{}, {}] });
    await user.click(screen.getByRole("button", { name: "Delete book" }));
    expect(screen.getByText("Its 2 quotes and thoughts will be deleted too.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete book and 2 quotes and thoughts" }));
    await screen.findByRole("heading", { level: 1, name: "Library" });
    expect(await db.passages.count()).toBe(0);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(async () => expect(await db.passages.count()).toBe(2));
  });

  it("is turned on and off in Settings, which says that nothing is deleted", async () => {
    const user = await open("#/settings", { on: false, passages: [{}] });
    const option = screen.getByRole("checkbox", { name: "Keep quotes and thoughts" });
    expect(option).not.toBeChecked();
    expect(screen.getByText(/You have 1 quote or thought saved/)).toBeInTheDocument();
    await user.click(option);
    await waitFor(() => expect(option).toBeChecked());
    expect(screen.getByText(/Turning this off hides your 1 quote or thought/)).toBeInTheDocument();
    await user.click(option);
    await waitFor(() => expect(option).not.toBeChecked());
    expect(await db.passages.count()).toBe(1);
  });
});

describe("on a book's page", () => {
  it("adds a quote with its line breaks, then undoes it", async () => {
    const user = await open("#/books/emma");
    await user.click(screen.getByRole("button", { name: "Add a quote or thought" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter the quote.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Text"), "Badly done{Enter}indeed");
    await user.type(screen.getByLabelText("Page (optional)"), "301");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("This book’s last page is 300.", { selector: "[role=alert] p" })).toBeInTheDocument();
    expect(screen.getByLabelText("Text")).toHaveValue("Badly done\nindeed");
    await user.type(screen.getByLabelText("Page (optional)"), "{Backspace}");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Quote · page 30")).toBeInTheDocument();
    const quote = document.querySelector("blockquote");
    expect(quote?.textContent).toBe("Badly done\nindeed");
    expect(quote).toHaveClass("whitespace-pre-line");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.queryByText("Quote · page 30")).toBeNull());
  });

  it("lists in page order, edits and deletes", async () => {
    const user = await open("#/books/emma", {
      passages: [{ text: "Loose", kind: "thought" }, { text: "Late", page: 20 }, { text: "Early", page: 3 }],
    });
    const items = () =>
      within(screen.getByRole("list", { name: "Quotes and thoughts" })).getAllByRole("listitem");
    expect(items().map((item) => item.textContent)).toEqual([
      "Quote · page 3Early", "Quote · page 20Late", "ThoughtLoose",
    ]);
    await user.click(screen.getByRole("button", { name: "Edit Thought: Loose" }));
    await user.type(screen.getByLabelText("Page (optional)"), "10{Enter}");
    await waitFor(() => expect(items()[1]).toHaveTextContent("Thought · page 10Loose"));
    await user.click(screen.getByRole("button", { name: "Delete Quote · page 3: Early" }));
    await waitFor(() => expect(items()).toHaveLength(2));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(items()).toHaveLength(3));
  });

  it("keeps typed text after a stray tap outside the sheet", async () => {
    const user = await open("#/books/emma");
    await user.click(screen.getByRole("button", { name: "Add a quote or thought" }));
    await user.type(screen.getByLabelText("Text"), "Draft");
    await user.click(screen.getByRole("dialog"));
    expect(screen.getByLabelText("Text")).toHaveValue("Draft");
  });
});

describe("searching quotes and thoughts", () => {
  it("shows the newest first and searches text, title and author", async () => {
    const user = await open("#/library", {
      passages: [
        { text: "Older café", page: 4 },
        { text: "Newer", kind: "thought", createdAt: "2026-03-01T09:00:00.000Z" },
      ],
    });
    await user.click(screen.getByRole("link", { name: "Search quotes and thoughts" }));
    await screen.findByRole("heading", { level: 1, name: "Quotes and thoughts" });
    const main = within(screen.getByRole("main"));
    const found = () => main.queryAllByRole("listitem").map((item) => item.textContent);
    expect(found()).toEqual(["EmmaThoughtNewer", "EmmaQuote · page 4Older café"]);

    const search = screen.getByRole("searchbox");
    await user.type(search, "CAFE austen");
    expect(found()).toEqual(["EmmaQuote · page 4Older café"]);
    expect(screen.getByText("1 quote or thought found.")).toBeInTheDocument();
    await user.type(search, "x");
    expect(screen.getByText("No quotes or thoughts match your search.")).toBeInTheDocument();
    await user.clear(search);
    await user.click(main.getAllByRole("link", { name: "Emma" })[0] as HTMLElement);
    expect(await screen.findByRole("heading", { level: 1, name: "Emma" })).toBeInTheDocument();
  });

  it("says so when there are none", async () => {
    await open("#/passages");
    expect(screen.getByText(/^Nothing here yet\./)).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });
});

describe("importing", () => {
  it("counts quotes and thoughts on both sides when either has some", async () => {
    const user = await open("#/settings", { passages: [{}, {}] });
    const before = await readAll();
    const file = createBackup({ ...before, passages: [] }, new Date().toISOString());
    await user.upload(
      screen.getByLabelText("Backup file"),
      new File([JSON.stringify(file)], "backup.json", { type: "application/json" }),
    );
    const sheet = within(await screen.findByRole("dialog", { name: "Replace all data?" }));
    expect(sheet.getByText("0 quotes and thoughts")).toBeInTheDocument();
    expect(sheet.getByText("2 quotes and thoughts")).toBeInTheDocument();
  });
});
