import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "../App";
import { db } from "../db/db";
import { addDays, dateParts, startOfWeek, toLocalDate } from "../domain/dates";
import { makeBook, makeChallenge, makeSession, makeWord } from "../test/factories";

const today = toLocalDate(new Date());

async function open(hash: string) {
  window.location.hash = hash;
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { level: 1 });
  return user;
}

describe("new words", () => {
  it("adds one from a book, then lists it from the library", async () => {
    await db.books.add(makeBook({ id: "emma", title: "Emma" }));
    const user = await open("#/books/emma");
    await user.click(screen.getByRole("button", { name: "Add a word" }));
    await user.type(screen.getByLabelText("Word"), "Valetudinarian");
    await user.type(screen.getByLabelText("Meaning (optional)"), "Anxious about health");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Anxious about health")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Back to library" }));
    await user.click(await screen.findByRole("link", { name: "New words" }));
    expect(await screen.findByText("Valetudinarian")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Emma" })).toHaveAttribute("href", "#/books/emma");
    await user.click(screen.getByRole("button", { name: "Delete Valetudinarian" }));
    await waitFor(async () => expect(await db.words.count()).toBe(0));
    await user.click(await screen.findByRole("button", { name: "Undo" }));
    expect(await screen.findByText("Valetudinarian")).toBeInTheDocument();
  });

  it("tests each word, and brings back the ones not known", async () => {
    await db.books.add(makeBook({ id: "emma" }));
    await db.words.bulkAdd([
      makeWord({ bookId: "emma", word: "One", meaning: "First" }),
      makeWord({ bookId: "emma", word: "Two", meaning: "Second" }),
      makeWord({ bookId: "emma", word: "Blank", meaning: undefined }),
    ]);
    const user = await open("#/words");
    await user.click(screen.getByRole("button", { name: "Test yourself" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("2 words to go")).toBeInTheDocument();
    expect(dialog.queryByText(/First|Second/)).toBeNull();
    const reveal = () => user.click(dialog.getByRole("button", { name: "Show meaning" }));
    await reveal();
    expect(dialog.getByText(/First|Second/)).toHaveFocus();
    await user.click(dialog.getByRole("button", { name: "Not yet" }));
    expect(dialog.getByText("2 words to go")).toBeInTheDocument();
    for (let turn = 0; turn < 2; turn += 1) {
      await reveal();
      await user.click(dialog.getByRole("button", { name: "I knew it" }));
    }
    expect(dialog.getByText("You knew 1 of 2 words first time.")).toBeInTheDocument();
  });

  it("says that a deleted book takes its words and leaves its challenges", async () => {
    await db.books.add(makeBook({ id: "emma" }));
    await db.words.add(makeWord({ bookId: "emma" }));
    await db.challenges.add(makeChallenge({ bookIds: ["emma"] }));
    const user = await open("#/books/emma");
    await user.click(screen.getByRole("button", { name: "Delete book" }));
    expect(screen.getByText("Its 1 word will be deleted too.")).toBeInTheDocument();
    expect(screen.getByText("It will no longer count towards your challenges.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete book and 1 word" })).toBeInTheDocument();
  });
});

describe("challenges", () => {
  it("adds one with its books, then edits and deletes it", async () => {
    await db.books.bulkAdd([
      makeBook({ id: "emma", title: "Emma", status: "finished", finishedOn: "2026-01-02" }),
      makeBook({ id: "dune", title: "Dune" }),
    ]);
    const user = await open("#/stats");
    await user.click(screen.getByRole("link", { name: /^Challenges/ }));
    await user.click(await screen.findByRole("button", { name: "Add a challenge" }));
    await user.type(screen.getByLabelText("Name"), "Two classics");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Enter a whole number of books/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Books to finish"), "2");
    await user.click(screen.getByRole("checkbox", { name: /Emma/ }));
    await user.click(screen.getByRole("checkbox", { name: /Dune/ }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    const card = await screen.findByRole("region", { name: "Two classics" });
    expect(card).toHaveTextContent("1 of 2 books finished");
    expect(card).not.toHaveTextContent("Complete");

    await user.click(screen.getByRole("button", { name: "Edit Two classics" }));
    await user.clear(screen.getByLabelText("Books to finish"));
    await user.type(screen.getByLabelText("Books to finish"), "1");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(card).toHaveTextContent("1 of 1 book finished · Complete"));

    await user.click(screen.getByRole("button", { name: "Edit Two classics" }));
    await user.click(screen.getByRole("button", { name: "Delete challenge" }));
    await waitFor(async () => expect(await db.challenges.count()).toBe(0));
    expect(await db.books.count()).toBe(2);
  });
});

describe("weekly and monthly goals", () => {
  it("sets them in Settings, shows them on Today, and clears them", async () => {
    await db.books.add(makeBook());
    await db.sessions.bulkAdd([
      makeSession(today, 30),
      makeSession(addDays(startOfWeek(today), -40), 50),
    ]);
    const user = await open("#/settings");
    const week = screen.getByLabelText("Pages a week (optional)");
    await user.type(week, "0{Enter}");
    expect(await screen.findByText(/1 or more, or leave it empty/)).toBeInTheDocument();
    await user.clear(week);
    await user.type(week, "150{Enter}");
    await waitFor(async () => expect((await db.settings.get("settings"))?.weeklyPages).toBe(150));
    await user.type(screen.getByLabelText("Pages a month (optional)"), "30{Enter}");
    await waitFor(async () => expect((await db.settings.get("settings"))?.monthlyPages).toBe(30));

    await user.click(screen.getByRole("link", { name: "Today" }));
    expect(await screen.findByText("30 of 150 pages")).toBeInTheDocument();
    expect(screen.getByText("30 of 30 pages · Goal met")).toBeInTheDocument();

    window.location.hash = "#/settings";
    await user.clear(await screen.findByLabelText("Pages a week (optional)"));
    await user.click(screen.getByRole("button", { name: "Save Pages a week (optional)" }));
    await waitFor(async () => expect(await db.settings.get("settings")).not.toHaveProperty("weeklyPages"));
  });
});

describe("comparing years", () => {
  const { year } = dateParts(today);

  it("puts two years side by side", async () => {
    await db.books.add(makeBook());
    await db.sessions.bulkAdd([makeSession(`${year - 1}-01-01`, 1234), makeSession(`${year}-01-01`, 60)]);
    const user = await open("#/compare");
    expect(screen.getByRole("row", { name: "Pages 1,234 60" })).toBeInTheDocument();
    expect(screen.getByText(`January: 1,234 in ${year - 1}, 60 in ${year}`)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("First year"), String(year));
    expect(screen.getByText("Choose two different years to compare.")).toBeInTheDocument();
  });

  it("explains itself when there is only one year", async () => {
    await open("#/compare");
    expect(screen.getByText(/All your reading so far is in/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
