import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { db, readAll } from "../db/db";
import { createBackup } from "../domain/backup";
import { addDays, toLocalDate } from "../domain/dates";
import { makeBook, makeSession } from "../test/factories";

const today = toLocalDate(new Date());

beforeEach(async () => {
  const book = makeBook({ title: "Emma" });
  await db.books.add(book);
  await db.sessions.add(makeSession(addDays(today, -1), 20, { bookId: book.id }));
  window.location.hash = "#/settings";
});

async function choose(user: ReturnType<typeof userEvent.setup>, text: string) {
  const file = new File([text], "backup.json", { type: "application/json" });
  await user.upload(await screen.findByLabelText("Backup file"), file);
}

describe("settings", () => {
  it("shows which version this is", async () => {
    render(<App />);
    expect(await screen.findByText(/^Version \d{4}\.\d{2}\.\d{2} \([0-9a-f]{7,}\)$/)).toBeVisible();
  });

  it("applies a new daily goal from today without recolouring yesterday", async () => {
    const user = userEvent.setup();
    render(<App />);
    const goal = await screen.findByLabelText("Pages a day");
    expect(goal).toHaveValue("20");
    await user.clear(goal);
    await user.type(goal, "40{Enter}");
    await screen.findByText("Goal saved.");
    await user.click(screen.getByRole("link", { name: "Today" }));
    expect(await screen.findByText("of 40 pages")).toBeInTheDocument();
    expect(document.querySelector(`[data-date="${addDays(today, -1)}"]`)).toHaveAttribute("data-level", "3");
  });

  it("switches theme", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("radio", { name: "Dark" }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
    await user.click(screen.getByRole("radio", { name: "Light" }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("light"));
  });

  it("explains an invalid import and changes nothing", async () => {
    const before = await readAll();
    const user = userEvent.setup();
    render(<App />);
    const broken = createBackup({ ...before, books: [] }, new Date().toISOString());
    await choose(user, JSON.stringify(broken));
    expect(await screen.findByText(/This file can’t be imported/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await readAll()).toEqual(before);
  });

  it("summarises a valid import and waits for confirmation", async () => {
    const before = await readAll();
    const other = makeBook({ title: "Persuasion" });
    const file = createBackup(
      { ...before, books: [other], sessions: [makeSession(today, 33, { bookId: other.id })] },
      new Date().toISOString(),
    );
    const user = userEvent.setup();
    render(<App />);
    await choose(user, JSON.stringify(file));
    const sheet = within(await screen.findByRole("dialog", { name: "Replace all data?" }));
    expect(sheet.getByText(/1 book, 1 reading session and 33 pages/)).toBeInTheDocument();
    expect(await readAll()).toEqual(before);
    await user.click(sheet.getByRole("button", { name: "Replace all data" }));
    await screen.findByText("Backup imported.");
    expect(await readAll()).toEqual(file.data);
  });

  it("deletes everything only after typed confirmation", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Delete all data" }));
    await user.click(screen.getByRole("button", { name: "Delete everything" }));
    expect(await screen.findByText("Type DELETE to confirm.")).toBeInTheDocument();
    expect(await db.books.count()).toBe(1);
    await user.type(screen.getByLabelText("Type DELETE to confirm"), "delete{Enter}");
    await screen.findByText("All data deleted.");
    expect(await db.books.count()).toBe(0);
    expect(await db.sessions.count()).toBe(0);
  });

  it("reminds about backups on Today until dismissed", async () => {
    window.location.hash = "#/";
    const user = userEvent.setup();
    const view = render(<App />);
    await user.click(await screen.findByRole("button", { name: "Dismiss: Back up your reading" }));
    expect(screen.queryByText("Back up your reading")).toBeNull();
    view.unmount();
    render(<App />);
    await screen.findByRole("button", { name: "Log reading" });
    expect(screen.queryByText("Back up your reading")).toBeNull();
  });
});

describe("exporting on an iPhone", () => {
  function mockShare(share: () => Promise<void>) {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    Object.assign(navigator, { canShare: () => true, share });
    Object.assign(URL, { createObjectURL: () => "blob:backup", revokeObjectURL: () => undefined });
  }
  afterEach(() => {
    vi.restoreAllMocks();
    Object.assign(navigator, { canShare: undefined, share: undefined });
  });
  const lastBackup = async () => (await readAll()).settings.lastBackupAt;

  it("records a backup that was shared, but not one that was cancelled", async () => {
    const user = userEvent.setup();
    mockShare(() => Promise.reject(new DOMException("", "AbortError")));
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Export backup" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Export backup" })).toBeEnabled());
    expect(await lastBackup()).toBeUndefined();
    mockShare(() => Promise.resolve());
    await user.click(screen.getByRole("button", { name: "Export backup" }));
    await screen.findByText("Backup exported.");
    expect(await lastBackup()).toBeDefined();
  });

  it("asks whether the file saved when sharing fails", async () => {
    const user = userEvent.setup();
    mockShare(() => Promise.reject(new DOMException("", "NotAllowedError")));
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Export backup" }));
    await user.click(await screen.findByRole("button", { name: "It didn’t save" }));
    expect(await lastBackup()).toBeUndefined();
    await user.click(screen.getByRole("button", { name: "Export backup" }));
    await user.click(await screen.findByRole("button", { name: "It’s saved" }));
    await screen.findByText("Backup exported.");
    expect(await lastBackup()).toBeDefined();
  });
});

describe("exporting to a spreadsheet", () => {
  it("saves the reading log without counting it as a backup", async () => {
    let saved: Blob | undefined;
    Object.assign(URL, { createObjectURL: (file: Blob) => ((saved = file), "blob:log"), revokeObjectURL: () => undefined });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: "Export reading log" }));
    expect(await screen.findByText("Reading log exported.")).toBeVisible();
    expect(saved).toMatchObject({ name: `page-days-reading-log-${today}.csv`, type: "text/csv" });
    expect(await saved?.text()).toContain(`${addDays(today, -1)},Emma,`);
    expect((await readAll()).settings.lastBackupAt).toBeUndefined();
    click.mockRestore();
  });
});

describe("stats", () => {
  it("shows totals and labelled charts", async () => {
    window.location.hash = "#/stats";
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: "Show more stats" }));
    const chart = within(await screen.findByRole("region", { name: /^Pages by weekday/ }));
    expect(chart.getAllByRole("listitem")).toHaveLength(7);
    expect(screen.getByText("Longest streak").nextSibling).toHaveTextContent("1day");
  });
});
