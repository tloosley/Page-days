import { useState } from "react";
import { challengeProgress } from "../domain/challenges";
import { dateParts } from "../domain/dates";
import { bookGoalFor } from "../domain/goals";
import { computeRecords, computeStats } from "../domain/reading";
import { count, formatDecimal, formatNumber } from "../domain/text";
import { useAppData } from "../ui/AppData";
import { Bar } from "../ui/bookParts";
import { ForwardIcon } from "../ui/icons";
import { JourneyCard } from "../ui/JourneyCard";
import { LinkCard } from "../ui/LinkCard";
import { MoreStats } from "../ui/MoreStats";
import { Page } from "../ui/Page";
import { Stat } from "../ui/Stat";

export function StatsScreen() {
  const { books, challenges, sessions, settings, today } = useAppData();
  const [expanded, setExpanded] = useState(false);
  const stats = computeStats(books, sessions, today);
  const { year } = dateParts(today);
  const complete = challenges.filter((challenge) => challengeProgress(challenge, books).isComplete).length;
  const goal = bookGoalFor(settings.bookGoals, year);

  return (
    <Page title="Stats">
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-3">
          <Stat label="This year" value={formatNumber(stats.year)} unit="pages" />
          <Stat
            label="Current streak"
            value={formatNumber(stats.currentStreak)}
            unit={stats.currentStreak === 1 ? "day" : "days"}
          />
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
            value={formatDecimal(stats.averagePerDay)}
            unit={stats.averageDays === 1 ? "pages, today only" : `pages, last ${stats.averageDays} days`}
          />
        </dl>
        <button
          type="button"
          className="btn btn-secondary w-full"
          aria-expanded={expanded}
          aria-controls="more-stats"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Show fewer stats" : "Show more stats"}
          <ForwardIcon className={`size-5 ${expanded ? "-rotate-90" : "rotate-90"}`} />
        </button>
        <div id="more-stats" hidden={!expanded} className="space-y-4">
          {expanded && (
            <MoreStats stats={stats} records={computeRecords(books, sessions, today)} year={year} />
          )}
        </div>
        <JourneyCard />
        <LinkCard to={`/year/${year}`} title="Your year">
          {year} day by day, and the books you finished
        </LinkCard>
        <LinkCard to="/compare" title="Compare years">
          Two years side by side, month by month
        </LinkCard>
        <LinkCard to="/challenges" title="Challenges">
          {challenges.length === 0
            ? "Set your own, such as three classics this year"
            : `${formatNumber(complete)} of ${count(challenges.length, "challenge")} complete`}
        </LinkCard>
      </div>
    </Page>
  );
}
