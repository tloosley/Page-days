import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { db, readAll } from "../db/db";
import { makeBook, makeSession } from "../test/factories";

const book = makeBook();
const user = userEvent.setup();

/** Only the date is faked, because the test database needs real timers. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 26, 12, 0) });
  await db.books.add(book);
});
afterEach(() => {
  vi.useRealTimers();
});

/** Moves the clock and lets the app notice, as it does when it is reopened. */
function setClock(day: number, hour: number, minute = 0) {
  vi.setSystemTime(new Date(2026, 11, day, hour, minute));
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
}

const log = async () => user.click(await screen.findByRole("button", { name: "Log reading" }));
const radio = (name: string) => screen.getByRole("radio", { name });
const page = () => screen.getByLabelText("Page number");
const date = () => screen.getByLabelText("Date");
const save = () => user.click(screen.getByRole("button", { name: "Save" }));

async function setDate(value: string) {
  await user.clear(date());
  await user.type(date(), value);
}

describe("a page reached on a past date", () => {
  beforeEach(async () => {
    await db.sessions.bulkAdd([
      makeSession("2026-12-18", 40, { bookId: book.id }),
      makeSession("2026-12-22", 70, { bookId: book.id }),
    ]);
  });

  it("previews the move, saves it and undoes it", async () => {
    const before = await readAll();
    render(<App />);
    await log();
    await setDate("2026-12-20");
    expect(radio("I reached page")).toBeChecked();
    expect(screen.getByText("You had reached page 40 of 300 by 20 Dec 2026.")).toBeInTheDocument();
    await user.type(page(), "70");
    expect(
      screen.getByText("That’s 30 pages, moved from your entry on 22 Dec 2026, which goes from 70 to 40."),
    ).toBeInTheDocument();
    await save();
    expect(await screen.findByText("Saved 30 pages, moved from your entry on 22 Dec 2026.")).toBeInTheDocument();
    const saved = await db.sessions.orderBy("date").toArray();
    expect(saved.map((session) => session.pages)).toEqual([40, 30, 40]);

    await user.click(screen.getByRole("button", { name: "Undo" }));
    await screen.findByText("Undone.");
    expect(await readAll()).toEqual(before);
  });

  it("explains a page that is too high, and keeps what was typed", async () => {
    render(<App />);
    await log();
    await setDate("2026-12-20");
    await user.type(page(), "110{Enter}");
    expect(await screen.findByText(/^The highest page you can enter is 109\./)).toBeInTheDocument();
    expect(page()).toHaveValue("110");
    expect(await db.sessions.count()).toBe(2);
  });

  it("clears a page number, but not a number of pages, on changing between today and a past date", async () => {
    render(<App />);
    await log();
    await user.type(page(), "120");
    await setDate("2026-12-23");
    expect(page()).toHaveValue("");
    await user.type(page(), "115");
    expect(screen.getByText("That’s 5 pages, from page 110.")).toBeInTheDocument();
    await user.click(radio("Pages read"));
    await user.type(screen.getByLabelText("Number of pages"), "12");
    await setDate("2026-12-26");
    expect(screen.getByLabelText("Number of pages")).toHaveValue("12");
  });
});

describe("last night", () => {
  it("starts on last night when yesterday has no pages, and keeps the date in step", async () => {
    setClock(26, 0, 30);
    render(<App />);
    await log();
    expect(within(screen.getByRole("group", { name: "Which day?" })).getAllByRole("radio")).toHaveLength(2);
    expect(radio("Last night")).toBeChecked();
    expect(date()).toHaveValue("2026-12-25");

    await user.click(radio("Today"));
    expect(date()).toHaveValue("2026-12-26");
    expect(radio("I’m now on page")).toBeChecked();
    await setDate("2026-12-20");
    expect(radio("Last night")).not.toBeChecked();
    expect(radio("Today")).not.toBeChecked();
    await setDate("2026-12-25");
    expect(radio("Last night")).toBeChecked();

    await user.type(page(), "24");
    await save();
    await waitFor(async () =>
      expect(await db.sessions.toArray()).toMatchObject([{ date: "2026-12-25", pages: 24 }]),
    );
  });

  it("starts on today when any book has pages for yesterday", async () => {
    const other = makeBook({ title: "Emma" });
    await db.books.add(other);
    await db.sessions.add(makeSession("2026-12-25", 5, { bookId: other.id }));
    setClock(26, 3, 59);
    render(<App />);
    await log();
    expect(radio("Today")).toBeChecked();
    expect(date()).toHaveValue("2026-12-26");
  });

  it("is not offered from 4 am, or for a chosen day", async () => {
    setClock(26, 4);
    render(<App />);
    await log();
    expect(screen.queryByRole("group", { name: "Which day?" })).toBeNull();
    expect(date()).toHaveValue("2026-12-26");
    await user.click(screen.getByRole("button", { name: "Close" }));

    setClock(26, 1);
    await user.click(screen.getByRole("button", { name: "Previous day" }));
    await user.click(screen.getByRole("button", { name: "Add pages for this day" }));
    expect(screen.queryByRole("group", { name: "Which day?" })).toBeNull();
    expect(date()).toHaveValue("2026-12-25");
  });

  it("keeps the typing and its day when the sheet stays open past 4 am and midnight", async () => {
    setClock(26, 3, 55);
    render(<App />);
    await log();
    await user.type(page(), "24");
    for (const [day, hour] of [[26, 4], [27, 0]] as const) {
      setClock(day, hour, 5);
      expect(page()).toHaveValue("24");
      expect(date()).toHaveValue("2026-12-25");
    }
    expect(screen.queryByRole("group", { name: "Which day?" })).toBeNull();
  });

  it("keeps today's typing on that day after midnight", async () => {
    setClock(26, 23, 55);
    render(<App />);
    await log();
    await user.type(page(), "24");
    setClock(27, 0, 5);
    expect(date()).toHaveValue("2026-12-26");
    await save();
    await waitFor(async () =>
      expect(await db.sessions.toArray()).toMatchObject([{ date: "2026-12-26", pages: 24 }]),
    );
  });

  it("follows today when nothing has been typed", async () => {
    setClock(26, 23, 55);
    render(<App />);
    await log();
    setClock(27, 0, 5);
    expect(date()).toHaveValue("2026-12-27");
    expect(radio("I’m now on page")).toBeChecked();
  });
});
