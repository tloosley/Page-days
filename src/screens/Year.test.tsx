import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { db } from "../db/db";
import { makeBook, makeSession } from "../test/factories";

/** The value and unit shown under a label, such as "31pages". */
const figure = (label: string) => screen.getByText(label).nextElementSibling;
const heading = (name: string) => screen.findByRole("heading", { level: 1, name });

async function open(hash: string) {
  window.location.hash = hash;
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { level: 1 });
  return user;
}

describe("your year", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 6, 15, 12) });
    const emma = makeBook({
      title: "Emma",
      author: "Jane Austen",
      status: "finished",
      finishedOn: "2025-03-04",
      rating: 4,
      notes: "Better the second time.",
    });
    await db.books.bulkAdd([
      emma,
      makeBook({ title: "Piranesi", status: "finished", finishedOn: "2025-01-20" }),
    ]);
    await db.sessions.bulkAdd([
      makeSession("2025-01-01", 31, { bookId: emma.id }),
      makeSession("2025-03-04", 1200, { bookId: emma.id }),
      makeSession("2026-07-15", 8, { bookId: emma.id }),
      makeSession("2026-07-16", 99, { bookId: emma.id }),
    ]);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens from Stats and goes back there", async () => {
    const user = await open("#/stats");
    await user.click(screen.getByRole("link", { name: /^Your year/ }));
    expect(await heading("2026")).toHaveFocus();
    expect(figure("Pages read")).toHaveTextContent("8pages");
    expect(screen.getByText("No books finished in 2026.")).toBeVisible();
    await user.click(screen.getByRole("link", { name: "Back to stats" }));
    await heading("Stats");
  });

  it("steps through the years, no further than the range", async () => {
    const user = await open("#/year/2026");
    expect(screen.queryByRole("link", { name: /^Next year/ })).toBeNull();
    await user.click(screen.getByRole("link", { name: "Previous year, 2025" }));
    await heading("2025");
    expect(screen.queryByRole("link", { name: /^Previous year/ })).toBeNull();
    expect(figure("Pages read")).toHaveTextContent("1,231pages");
    await user.click(screen.getByRole("link", { name: "Next year, 2026" }));
    await heading("2026");
  });

  it("draws the year as one picture, with no days after today", async () => {
    const user = await open("#/year/2026");
    const region = screen.getByRole("region", { name: "Pages by day, 2026" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(within(region).queryAllByRole("button")).toEqual([]);
    expect(within(region).getByRole("img")).toHaveAccessibleName(
      "You read on 1 of 196 days. The most in one day was 8 pages, on 15 July 2026.",
    );
    const days = () => [...document.querySelectorAll<HTMLElement>("[data-date]")].map((day) => day.dataset.date);
    expect(days().at(-1)).toBe("2026-07-15");
    await user.click(screen.getByRole("link", { name: "Previous year, 2025" }));
    await heading("2025");
    expect(days()).toHaveLength(365);
  });

  it("narrows the figures and books to a month", async () => {
    const user = await open("#/year/2025");
    const books = () =>
      within(screen.getByRole("region", { name: /^Finished in/ }))
        .queryAllByRole("link")
        .map((link) => link.textContent);
    expect(books()).toEqual(["Piranesi", "Emma"]);
    expect(screen.getByText("Page totals count only the reading you logged.")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Pages by month, 2025" })).toBeVisible();

    await user.selectOptions(screen.getByLabelText("Show"), "March");
    expect(figure("Pages read")).toHaveTextContent("1,200pages");
    expect(books()).toEqual(["Emma"]);
    expect(screen.getByText("Finished 4 Mar 2025 · 4 out of 5")).toBeVisible();
    expect(screen.getByText("Better the second time.")).toBeVisible();
    expect(screen.queryByText("Page totals count only the reading you logged.")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Pages by month, 2025" })).toBeNull();

    await user.selectOptions(screen.getByLabelText("Show"), "February");
    expect(screen.getByText("No books finished in February 2025.")).toBeVisible();
  });

  it("offers months up to now, and shows the book goal each year had", async () => {
    await db.settings.put({ id: "settings", theme: "system", bookGoals: [2025, 2026].map((fromYear) => ({ fromYear, books: fromYear - 2015 })) });
    const user = await open("#/year/2026");
    const options = () => within(screen.getByLabelText("Show")).getAllByRole("option");
    expect(options().at(-1)).toHaveTextContent("July");
    expect(figure("Books finished")).toHaveTextContent("0of 11 books");
    await user.click(screen.getByRole("link", { name: "Previous year, 2025" }));
    await heading("2025");
    expect(options()).toHaveLength(13);
    expect(figure("Books finished")).toHaveTextContent("2of 10 books");
  });

  it("says when the current year has nothing yet, and still leads to the last one", async () => {
    await db.sessions.where("date").startsWith("2026").delete();
    await open("#/year/2026");
    expect(screen.getByText(/^Nothing logged in 2026 yet\./)).toBeVisible();
    expect(screen.queryByLabelText("Show")).toBeNull();
    expect(screen.getByRole("link", { name: "Previous year, 2025" })).toBeVisible();
  });

  it.each(["2024", "2027", "last-year", "02025"])("sends /year/%s to Stats", async (year) => {
    await open(`#/year/${year}`);
    await heading("Stats");
    await waitFor(() => expect(window.location.hash).toBe("#/stats"));
  });

  it("leaves out the grid and chart for a year with books but no logged pages", async () => {
    await db.books.add(makeBook({ title: "Persuasion", status: "finished", finishedOn: "2019-05-01" }));
    window.location.hash = "#/year/2019";
    render(<App />);
    expect(await screen.findByRole("link", { name: "Persuasion" })).toBeInTheDocument();
    expect(screen.queryByText(/^Pages by/)).toBeNull();
  });
});
