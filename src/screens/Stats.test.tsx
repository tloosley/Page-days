import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "../App";
import { exportBackup } from "../db/actions";
import { db } from "../db/db";
import { parseBackup } from "../domain/backup";
import { toLocalDate } from "../domain/dates";
import { makeBook, makeSession } from "../test/factories";

const today = toLocalDate(new Date());

describe("more stats", () => {
  it("opens and closes, leaving the journey in view", async () => {
    const book = makeBook({ title: "Emma", status: "finished", finishedOn: today, rating: 4.5 });
    const other = makeBook({ title: "Dune", totalPages: 900, rating: 3 });
    await db.books.bulkAdd([book, other]);
    await db.sessions.bulkAdd([
      makeSession("2025-03-01", 40, { bookId: book.id }),
      makeSession("2025-03-01", 10, { bookId: other.id }),
      makeSession(today, 25, { bookId: other.id }),
    ]);
    window.location.hash = "#/stats";
    const user = userEvent.setup();
    render(<App />);
    const more = await screen.findByRole("button", { name: "Show more stats" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Best day")).toBeNull();

    await user.click(more);
    const figure = (label: string) => screen.getByText(label).nextSibling;
    expect(figure("All time")).toHaveTextContent("75pages");
    expect(figure("Days read")).toHaveTextContent("2days in all");
    expect(figure("Best day")).toHaveTextContent("50pages, 1 Mar 2025");
    expect(figure("Average reading day")).toHaveTextContent("37.5pages");
    expect(figure("Longest book finished")).toHaveTextContent("300pages, Emma");
    expect(figure("Average rating")).toHaveTextContent("3.8out of 5, from 2 books");

    await user.click(screen.getByRole("button", { name: "Show fewer stats" }));
    expect(screen.queryByText("Best day")).toBeNull();
    expect(screen.getByRole("region", { name: "Your reading journey" })).toBeVisible();
  });
});

describe("the reading journey on Stats", () => {
  it("shows the distance, changes the length of a page, and keeps the choice in backups", async () => {
    const book = makeBook();
    await db.books.add(book);
    await db.sessions.add(makeSession(today, 100, { bookId: book.id }));
    window.location.hash = "#/stats";
    const user = userEvent.setup();
    render(<App />);
    const card = within(await screen.findByRole("region", { name: "Your reading journey" }));
    expect(card.getByText("100 miles")).toBeVisible();
    expect(card.getByText("(161 km)")).toBeVisible();
    expect(card.getByText(/^About the same as/)).toHaveTextContent(
      "About the same as London to Birmingham, which is 101 miles.",
    );
    expect(card.getByText("Next: London to Cardiff, after 32 more pages.")).toBeVisible();

    await user.selectOptions(card.getByLabelText("Length of one page"), "A paperback page (19.8 cm)");
    expect(await card.findByText("19.8 m")).toBeVisible();
    expect(card.getByText(/^About the same as/)).toHaveTextContent("the length of a cricket pitch, which is 20.1 m.");

    const file = await exportBackup();
    const parsed = parseBackup(JSON.stringify(file), today);
    expect(parsed.ok && parsed.backup.data.settings.pageLength).toBe("paper");
    const settings = { ...file.data.settings, pageLength: "furlong" };
    const wrong = parseBackup(JSON.stringify({ ...file, data: { ...file.data, settings } }), today);
    expect(wrong).toEqual({ ok: false, errors: ["Settings: “pageLength” has an unknown value"] });
  });

  it("waits for the first pages", async () => {
    window.location.hash = "#/stats";
    render(<App />);
    expect(await screen.findByText("Log some pages to set off.")).toBeVisible();
    await waitFor(() => expect(screen.getByLabelText("Length of one page")).toHaveValue("mile"));
  });
});
