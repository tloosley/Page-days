import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { db } from "./db/db";
import { addDays, formatLongDate, toLocalDate } from "./domain/dates";
import { makeBook, makeSession } from "./test/factories";

const today = toLocalDate(new Date());
const square = (date: string) =>
  screen.getByRole("button", { name: new RegExp(`^${formatLongDate(date)}, `) });

// Noon, because in the small hours the log sheet may start on yesterday.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${today}T12:00:00`) });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the main flow", () => {
  it("adds a book, logs pages, and updates the day's total and grid level", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(await screen.findByLabelText("Title"), "Middlemarch");
    await user.type(screen.getByLabelText("Total pages"), "300");
    await user.click(screen.getByRole("button", { name: "Add book" }));

    await user.click(await screen.findByRole("button", { name: "Log reading" }));
    expect(square(today)).toHaveAttribute("data-level", "0");
    const sheet = within(screen.getByRole("dialog", { name: "Log reading" }));
    const page = sheet.getByLabelText("Page number");
    expect(page).toHaveFocus();
    await user.type(page, "24");
    expect(sheet.getByText("That’s 24 pages, from page 0.")).toBeInTheDocument();
    await user.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(square(today)).toHaveAttribute("data-level", "3"));
    expect(square(today)).toHaveAccessibleName(`${formatLongDate(today)}, 24 pages`);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: /today/ })).toHaveAttribute("aria-valuetext", "24 of 20");
    expect(screen.getByText("1-day streak")).toBeInTheDocument();
    expect(screen.getByText(/Page 24 of 300/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(square(today)).toHaveAttribute("data-level", "0"));
    expect(await db.sessions.count()).toBe(0);
  });

  it("offers to finish a book on its last page", async () => {
    const book = makeBook({ totalPages: 50 });
    const yesterday = addDays(today, -1);
    await db.books.add(book);
    await db.sessions.add(makeSession(yesterday, 40, { bookId: book.id }));
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: "Log reading" }));
    await user.type(screen.getByLabelText("Page number"), "50{Enter}");
    const sheet = within(await screen.findByRole("dialog", { name: "Mark as finished?" }));
    await waitFor(() => expect(sheet.getByLabelText("Finished on")).toHaveValue(today));
    await user.click(sheet.getByRole("button", { name: "4 out of 5" }));
    await user.click(sheet.getByRole("button", { name: "Mark as finished" }));
    await waitFor(async () =>
      expect(await db.books.get(book.id)).toMatchObject({ status: "finished", finishedOn: today, rating: 4 }),
    );
  });
});

describe("when something is wrong", () => {
  it("explains a rejected entry and keeps what was typed", async () => {
    await db.books.add(makeBook({ totalPages: 50 }));
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Log reading" }));
    await user.type(screen.getByLabelText("Page number"), "51{Enter}");
    expect(await screen.findByText("This book’s last page is 50.")).toBeInTheDocument();
    expect(screen.getByLabelText("Page number")).toHaveValue("51");
  });

  it("says so when the database refuses a write, and keeps what was typed", async () => {
    await db.books.add(makeBook());
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Log reading" }));
    await user.type(screen.getByLabelText("Page number"), "20");
    const put = vi.spyOn(db.sessions, "put").mockRejectedValue(new Error("Disk error"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/^Not saved: Page Days couldn’t write/)).toBeInTheDocument();
    expect(screen.getByLabelText("Page number")).toHaveValue("20");
    put.mockRestore();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(async () => expect(await db.sessions.count()).toBe(1));
  });

  it("adds pages read on a past date", async () => {
    await db.books.add(makeBook());
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Previous day" }));
    await user.click(screen.getByRole("button", { name: "Add pages for this day" }));
    await user.click(screen.getByRole("radio", { name: "Pages read" }));
    await user.type(screen.getByLabelText("Number of pages"), "12{Enter}");
    await waitFor(() => expect(square(addDays(today, -1))).toHaveAttribute("data-level", "2"));
  });
});

describe("the grid", () => {
  it("has one tab stop and moves with the arrow keys", async () => {
    await db.books.add(makeBook());
    const user = userEvent.setup();
    render(<App />);
    const group = await screen.findByRole("group", { name: /Pages read each day/ });
    const tabStops = () => within(group).getAllByRole("button").filter((button) => button.tabIndex === 0);
    expect(tabStops()).toEqual([square(today)]);
    expect(within(group).queryByRole("button", { name: new RegExp(`^${formatLongDate(addDays(today, 1))}`) })).toBeNull();

    square(today).focus();
    await user.keyboard("{ArrowUp}{ArrowLeft}");
    expect(square(addDays(today, -8))).toHaveFocus();
    expect(tabStops()).toEqual([square(addDays(today, -8))]);
    await user.keyboard("{End}{ArrowRight}");
    expect(square(today)).toHaveFocus();
  });
});
