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
