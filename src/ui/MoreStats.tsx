import { formatDate, monthName, WEEKDAYS } from "../domain/dates";
import type { Records, Stats } from "../domain/reading";
import { count, formatDecimal, formatNumber } from "../domain/text";
import { BarChart } from "./BarChart";
import { Stat } from "./Stat";

/** Everything on Stats beyond the headline figures. */
export function MoreStats({ stats, records, year }: { stats: Stats; records: Records; year: number }) {
  const { bestDay, longestBook, averageRating } = records;
  return (
    <>
      <dl className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label="This week" value={formatNumber(stats.week)} unit="pages" />
        <Stat label="This month" value={formatNumber(stats.month)} unit="pages" />
        <Stat label="All time" value={formatNumber(records.pages)} unit="pages" />
      </dl>
      <dl className="grid grid-cols-2 gap-3">
        <Stat
          label="Longest streak"
          value={formatNumber(stats.longestStreak)}
          unit={stats.longestStreak === 1 ? "day" : "days"}
        />
        <Stat
          label="Days read"
          value={formatNumber(records.daysRead)}
          unit={records.daysRead === 1 ? "day in all" : "days in all"}
        />
        {bestDay && (
          <>
            <Stat
              label="Best day"
              value={formatNumber(bestDay.pages)}
              unit={`${bestDay.pages === 1 ? "page" : "pages"}, ${formatDate(bestDay.date)}`}
            />
            <Stat
              label="Average reading day"
              value={formatDecimal(records.pages / records.daysRead)}
              unit="pages, on days you read"
            />
          </>
        )}
        {longestBook && (
          <Stat
            label="Longest book finished"
            value={formatNumber(longestBook.totalPages)}
            unit={`${longestBook.totalPages === 1 ? "page" : "pages"}, ${longestBook.title}`}
          />
        )}
        {averageRating && (
          <Stat
            label="Average rating"
            value={formatDecimal(averageRating.stars)}
            unit={`out of 5, from ${count(averageRating.books, "book")}`}
          />
        )}
      </dl>
      <BarChart
        title={`Pages by weekday, ${year}`}
        bars={WEEKDAYS.map((label, index) => ({ label, value: stats.byWeekday[index] ?? 0 }))}
      />
      <BarChart
        title={`Pages by month, ${year}`}
        bars={stats.byMonth.map((value, index) => ({ label: monthName(index + 1), value }))}
      />
    </>
  );
}
