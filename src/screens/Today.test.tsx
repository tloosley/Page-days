import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { db } from "../db/db";
import { addDays, toLocalDate } from "../domain/dates";
import { makeBook, makeSession } from "../test/factories";

const today = toLocalDate(new Date());

// Noon, because in the small hours the log sheet may start on yesterday.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${today}T12:00:00`) });
});
afterEach(() => {
  vi.useRealTimers();
});

async function addReading(title: string, ...entries: [daysAgo: number, note?: string][]) {
  const book = makeBook({ title });
  await db.books.add(book);
  await db.sessions.bulkAdd(
    entries.map(([ago, note]) => makeSession(addDays(today, -ago), 5, { bookId: book.id, note })),
  );
}

describe("books on Today", () => {
  it("gives each book its own Log button and shows the last note", async () => {
    await addReading("Emma", [1, "Anna has found the letter"], [2]);
    await addReading("Dune", [0]);
    const user = userEvent.setup();
    render(<App />);
    const list = within(await screen.findByRole("region", { name: "Reading now" }));
    expect(list.getAllByRole("listitem")).toHaveLength(2);
    expect(list.getByText("Anna has found the letter")).toHaveTextContent(
      "Last read yesterday: Anna has found the letter",
    );
    await user.click(list.getByRole("button", { name: "Log Emma" }));
    expect(screen.getByLabelText("Book")).toHaveDisplayValue("Emma");
  });

  it("shows three books at most, and no extra button for one", async () => {
    await addReading("Emma", [0]);
    const view = render(<App />);
    await screen.findByRole("region", { name: "Reading now" });
    expect(screen.queryByRole("button", { name: "Log Emma" })).toBeNull();
    view.unmount();
    for (const title of ["Dune", "Piranesi", "Ulysses"]) await addReading(title, [1]);
    render(<App />);
    expect(await screen.findByRole("link", { name: "See all 4 in your library" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Log (?!reading)/ })).toHaveLength(3);
  });
});

describe("the habit lines", () => {
  it("keeps the recent rhythm after a missed day", async () => {
    await addReading("Emma", [2], [3], [4], [6]);
    render(<App />);
    expect(await screen.findByText("Read on 4 of the last 6 days")).toBeInTheDocument();
    expect(screen.queryByText(/streak/)).toBeNull();
    expect(screen.getAllByText(/^Last read /)).toHaveLength(2);
  });

  it("starts gently with no entries", async () => {
    await addReading("Emma");
    render(<App />);
    expect(await screen.findByText("Nothing logged yet")).toBeInTheDocument();
    expect(screen.queryByText(/Read on/)).toBeNull();
  });
});
