import type { ReactNode } from "react";
import { Link } from "react-router";
import { dateParts, monthName, WEEKDAYS } from "../domain/dates";
import { bookGoalFor } from "../domain/goals";
import { computeStats } from "../domain/reading";
import { count, formatNumber } from "../domain/text";
import { useAppData } from "../ui/AppData";
import { BarChart } from "../ui/BarChart";
import { Bar } from "../ui/bookParts";
import { ForwardIcon } from "../ui/icons";
import { JourneyCard } from "../ui/JourneyCard";
import { Page } from "../ui/Page";

export function StatsScreen() {
  const { books, sessions, settings, today } = useAppData();
  const stats = computeStats(books, sessions, today);
  const { year } = dateParts(today);
  const goal = bookGoalFor(settings.bookGoals, dateParts(today).year);

  return (
    <Page title="Stats">
      <div className="space-y-4">
        <dl className="grid grid-cols-3 gap-2 sm:gap-3">
          <Stat label="This week" value={formatNumber(stats.week)} unit="pages" />
          <Stat label="This month" value={formatNumber(stats.month)} unit="pages" />
          <Stat label="This year" value={formatNumber(stats.year)} unit="pages" />
        </dl>
        <dl className="grid grid-cols-2 gap-3">
          <Stat
            label="Current streak"
            value={formatNumber(stats.currentStreak)}
            unit={stats.currentStreak === 1 ? "day" : "days"}
          />
          <Stat
            label="Longest streak"
            value={formatNumber(stats.longestStreak)}
            unit={stats.longestStreak === 1 ? "day" : "days"}
          />
        </dl>
        <dl className="grid grid-cols-2 gap-3">
          <Stat
            label={`Finished in ${year}`}
            value={formatNumber(stats.finishedThisYear)}
            unit={goal ? `of ${count(goal, "book")}` : stats.finishedThisYear === 1 ? "book" : "books"}
          >
            {goal && (
              <Bar value={stats.finishedThisYear} max={goal} label="Books finished against your yearly goal" />
            )}
          </Stat>
          <Stat
            label="Daily average"
            value={stats.averagePerDay.toLocaleString("en-GB", { maximumFractionDigits: 1 })}
            unit={stats.averageDays === 1 ? "pages, today only" : `pages, last ${stats.averageDays} days`}
          />
        </dl>
        <Link to={`/year/${year}`} className="card flex items-center gap-3 py-3 hover:bg-sunken">
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Your year</span>
            <span className="block text-sm text-muted">{year} day by day, and the books you finished</span>
          </span>
          <ForwardIcon className="size-5 shrink-0 text-muted" />
        </Link>
        <JourneyCard />
        <BarChart
          title={`Pages by weekday, ${year}`}
          bars={WEEKDAYS.map((label, index) => ({ label, value: stats.byWeekday[index] ?? 0 }))}
        />
        <BarChart
          title={`Pages by month, ${year}`}
          bars={stats.byMonth.map((value, index) => ({ label: monthName(index + 1), value }))}
        />
      </div>
    </Page>
  );
}

export function Stat({
  label,
  value,
  unit,
  children,
}: {
  label: string;
  value: string;
  unit: string;
  children?: ReactNode;
}) {
  return (
    <div className="card flex flex-col px-2.5 py-3 sm:px-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd>
        <span className="block text-xl font-semibold tracking-tight min-[360px]:text-2xl">{value}</span>
        <span className="block text-sm text-muted">{unit}</span>
        {children && <div className="mt-2">{children}</div>}
      </dd>
    </div>
  );
}
