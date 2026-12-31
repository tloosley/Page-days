import { useState } from "react";
import { isLoggable, sortByRecentlyRead } from "../domain/books";
import { addDays, formatDate, formatRecentDate, startOfMonth, startOfWeek, weekdayIndex, WEEKDAYS } from "../domain/dates";
import { goalOn } from "../domain/goals";
import { gridStart } from "../domain/grid";
import { compareSessions } from "../domain/progress";
import { currentStreak, lastDayRead, pagesInRange, readingRhythm } from "../domain/reading";
import { count, formatNumber } from "../domain/text";
import type { LocalDate } from "../domain/types";
import { useAppData } from "../ui/AppData";
import { BackupReminder } from "../ui/BackupReminder";
import { BookForm } from "../ui/BookForm";
import { Bar } from "../ui/bookParts";
import { ContributionGrid } from "../ui/ContributionGrid";
import { EntryList } from "../ui/EntryList";
import { BackIcon, ForwardIcon, PlusIcon } from "../ui/icons";
import { InstallNotice } from "../ui/InstallNotice";
import { Page } from "../ui/Page";
import { ReadingBooks } from "../ui/ReadingBooks";
import { useSheets } from "../ui/sheetContext";

function withWeekday(date: LocalDate): string {
  return `${WEEKDAYS[weekdayIndex(date)]} ${formatDate(date)}`;
}

export function TodayScreen() {
  const { books, today } = useAppData();
  return (
    <Page title="Today" subtitle={withWeekday(today)}>
      <InstallNotice />
      <BackupReminder />
      {books.length === 0 ? <FirstBook /> : <Reading />}
    </Page>
  );
}

function FirstBook() {
  return (
    <section aria-labelledby="first-book" className="card">
      <h2 id="first-book" className="text-lg font-semibold">
        Add your first book
      </h2>
      <p className="mt-1 mb-4 text-muted">
        Then log the pages you read. Each day you read fills in a square.
      </p>
      <BookForm />
    </section>
  );
}

function Reading() {
  const { books, goals, today, sessionsByBook, pagesByDate, earliestEntry } = useAppData();
  const { open } = useSheets();
  // Null follows today, including past midnight.
  const [chosenDay, setChosenDay] = useState<LocalDate | null>(null);
  const selected = chosenDay && chosenDay < today ? chosenDay : today;
  const select = (date: LocalDate) => setChosenDay(date === today ? null : date);

  const pagesToday = pagesByDate.get(today) ?? 0;
  const goal = goalOn(goals, today);
  const streak = currentStreak(pagesByDate, today);
  const rhythm = readingRhythm(pagesByDate, earliestEntry, today);
  const lastRead = lastDayRead(pagesByDate, today);
  const reading = sortByRecentlyRead(
    books.filter((book) => book.status === "reading"),
    sessionsByBook,
  );

  return (
    <div className="space-y-6">
      <section aria-label="Today’s reading">
        <div className="mb-2 flex items-end justify-between gap-4">
          <p>
            <span className="text-4xl font-semibold tracking-tight">{formatNumber(pagesToday)}</span>{" "}
            <span className="text-muted">of {count(goal, "page")}</span>
          </p>
          <p className="pb-1 text-right">
            {streak > 0 ? (
              `${formatNumber(streak)}-day streak`
            ) : (
              <span className="text-muted">
                {lastRead ? `Last read ${formatRecentDate(lastRead, today)}` : "Nothing logged yet"}
              </span>
            )}
          </p>
        </div>
        <Bar value={pagesToday} max={goal} label="Pages read today against your goal" />
        <PeriodGoals />
        {rhythm && (
          <p className="mt-2">
            Read on {rhythm.daysRead} of the last {rhythm.days} days
          </p>
        )}
      </section>

      <section aria-label="Reading history">
        <ContributionGrid
          today={today}
          earliestEntry={earliestEntry}
          pagesByDate={pagesByDate}
          goals={goals}
          selected={selected}
          onSelect={select}
        />
        <DayDetails date={selected} onSelect={select} />
      </section>

      {reading.length > 0 && <ReadingBooks books={reading} />}

      <div className="sticky bottom-(--tab-bar) z-10 -mx-1 bg-paper px-1 py-3">
        {books.some(isLoggable) ? (
          <button
            type="button"
            className="btn btn-primary min-h-12 w-full"
            onClick={() => open({ kind: "log" })}
          >
            <PlusIcon className="size-5" />
            Log reading
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary min-h-12 w-full"
            onClick={() => open({ kind: "add-book" })}
          >
            <PlusIcon className="size-5" />
            Add your next book
          </button>
        )}
      </div>
    </div>
  );
}

/** The optional weekly and monthly goals, for the week and month so far. */
function PeriodGoals() {
  const { sessions, settings, today } = useAppData();
  const goals = [
    { label: "This week", from: startOfWeek(today), goal: settings.weeklyPages },
    { label: "This month", from: startOfMonth(today), goal: settings.monthlyPages },
  ].flatMap(({ goal, ...rest }) => (goal ? [{ ...rest, goal }] : []));
  if (goals.length === 0) return null;
  return (
    <div className="mt-3 space-y-3">
      {goals.map(({ label, from, goal }) => {
        const pages = pagesInRange(sessions, from, today);
        return (
          <div key={label}>
            <p className="mb-1 flex justify-between gap-4 text-sm">
              <span>{label}</span>
              <span className="text-muted">
                {formatNumber(pages)} of {count(goal, "page")}
                {pages >= goal && " · Goal met"}
              </span>
            </p>
            <Bar value={pages} max={goal} label={`${label}’s pages against your goal`} />
          </div>
        );
      })}
    </div>
  );
}

function DayDetails({ date, onSelect }: { date: LocalDate; onSelect: (date: LocalDate) => void }) {
  const { books, goals, sessions, today, pagesByDate, earliestEntry } = useAppData();
  const { open } = useSheets();
  const entries = sessions.filter((session) => session.date === date).sort(compareSessions);
  const pages = pagesByDate.get(date) ?? 0;

  return (
    <div className="card mt-4 pt-2 pb-2">
      <div className="flex items-center justify-between gap-1">
        <button
          type="button"
          className="icon-btn -ml-2"
          aria-label="Previous day"
          disabled={date <= gridStart(today, earliestEntry)}
          onClick={() => onSelect(addDays(date, -1))}
        >
          <BackIcon />
        </button>
        <div aria-live="polite" className="min-w-0 text-center">
          <h2 className="font-semibold">{date === today ? `Today, ${formatDate(date)}` : withWeekday(date)}</h2>
          <p className="text-sm text-muted">
            {count(pages, "page")} · goal {formatNumber(goalOn(goals, date))}
          </p>
        </div>
        <button
          type="button"
          className="icon-btn -mr-2"
          aria-label="Next day"
          disabled={date >= today}
          onClick={() => onSelect(addDays(date, 1))}
        >
          <ForwardIcon />
        </button>
      </div>
      {entries.length > 0 ? (
        <EntryList sessions={entries} titleBy="book" />
      ) : (
        <p className="py-3 text-center text-muted">Nothing logged.</p>
      )}
      {date !== today && books.some(isLoggable) && (
        <button
          type="button"
          className="btn btn-quiet w-full"
          onClick={() => open({ kind: "log", date })}
        >
          Add pages for this day
        </button>
      )}
    </div>
  );
}
