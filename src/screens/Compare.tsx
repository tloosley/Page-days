import { useState } from "react";
import { dateParts, monthName, shortMonthName } from "../domain/dates";
import { formatNumber } from "../domain/text";
import { compareYears, yearRange, type YearFigures } from "../domain/year";
import { useAppData } from "../ui/AppData";
import { Field } from "../ui/fields";
import { Page } from "../ui/Page";

export function CompareScreen() {
  const { books, sessions, today } = useAppData();
  const { first, last } = yearRange(books, sessions, today);
  const [chosen, setChosen] = useState<readonly [number, number]>([last - 1, last]);
  const years = Array.from({ length: last - first + 1 }, (_, index) => last - index);

  return (
    <Page title="Compare years" back={{ to: "/stats", label: "Back to stats" }}>
      {years.length < 2 ? (
        <p className="text-muted">
          All your reading so far is in {last}. Once there’s another year, you can see the two side by side
          here.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <YearSelect
              label="First year"
              years={years}
              value={chosen[0]}
              onChange={(year) => setChosen([year, chosen[1]])}
            />
            <YearSelect
              label="Second year"
              years={years}
              value={chosen[1]}
              onChange={(year) => setChosen([chosen[0], year])}
            />
          </div>
          {chosen[0] === chosen[1] ? (
            <p className="text-muted">Choose two different years to compare.</p>
          ) : (
            <Comparison figures={compareYears(books, sessions, chosen, today)} today={today} />
          )}
        </div>
      )}
    </Page>
  );
}

function YearSelect({
  label,
  years,
  value,
  onChange,
}: {
  label: string;
  years: readonly number[];
  value: number;
  onChange: (year: number) => void;
}) {
  return (
    <Field label={label}>
      {(props) => (
        <select
          {...props}
          className="field"
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
        >
          {years.map((year) => (
            <option key={year}>{year}</option>
          ))}
        </select>
      )}
    </Field>
  );
}

function Comparison({ figures, today }: { figures: readonly [YearFigures, YearFigures]; today: string }) {
  const { day, month } = dateParts(today);
  const rows: { label: string; value: (figures: YearFigures) => number | null }[] = [
    ...(figures[0].pagesByNow === null
      ? []
      : [
          {
            label: `Pages by ${day} ${shortMonthName(month)}`,
            value: ({ pagesByNow }: YearFigures) => pagesByNow,
          },
        ]),
    { label: "Pages", value: ({ summary }) => summary.pages },
    { label: "Days read", value: ({ summary }) => summary.daysRead },
    { label: "Books finished", value: ({ summary }) => summary.finished.length },
    { label: "Longest streak, days", value: ({ summary }) => summary.longestStreak },
  ];

  return (
    <>
      <div className="card">
        <table className="w-full">
          <caption className="sr-only">
            {figures[0].year} and {figures[1].year} side by side
          </caption>
          <thead>
            <tr className="border-b border-line">
              <td />
              {figures.map(({ year }) => (
                <th key={year} scope="col" className="py-2 pl-3 text-right font-semibold">
                  {year}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ label, value }) => (
              <tr key={label}>
                <th scope="row" className="py-2 text-left font-normal text-muted">
                  {label}
                </th>
                {figures.map((side) => (
                  <td key={side.year} className="py-2 pl-3 text-right tabular-nums">
                    {formatNumber(value(side) ?? 0)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <MonthsChart figures={figures} />
    </>
  );
}

const BAR_COLOURS = ["bg-muted", "bg-accent"] as const;

function MonthsChart({ figures }: { figures: readonly [YearFigures, YearFigures] }) {
  const max = Math.max(1, ...figures.flatMap(({ months }) => months));
  return (
    <section aria-labelledby="months" className="card">
      <h2 id="months" className="font-semibold">
        Pages by month
      </h2>
      <p aria-hidden="true" className="mt-1 mb-3 flex gap-4 text-sm">
        {figures.map(({ year }, index) => (
          <span key={year} className="inline-flex items-center gap-1.5">
            <span className={`size-3 rounded-sm ${BAR_COLOURS[index] ?? ""}`} />
            {year}
          </span>
        ))}
      </p>
      <ul className="space-y-3">
        {Array.from({ length: 12 }, (_, month) => (
          <li key={month} className="flex items-center gap-2 text-sm">
            <span aria-hidden="true" className="w-9 shrink-0 text-muted">
              {monthName(month + 1).slice(0, 3)}
            </span>
            <span aria-hidden="true" className="min-w-0 flex-1 space-y-0.5 border-l border-line">
              {figures.map(({ year, months }, index) => {
                const pages = months[month];
                return (
                  <span key={year} className="flex items-center gap-2 leading-4">
                    <span
                      className={`h-3 rounded-r ${BAR_COLOURS[index] ?? ""}`}
                      style={{ width: `calc((100% - 4rem) * ${(pages ?? 0) / max})` }}
                    />
                    {/* A month that hasn't come yet is not the same as one with no reading. */}
                    <span className="tabular-nums">{pages === undefined ? "–" : formatNumber(pages)}</span>
                  </span>
                );
              })}
            </span>
            <span className="sr-only">
              {monthName(month + 1)}:{" "}
              {figures
                .map(({ year, months }) => {
                  const pages = months[month];
                  return `${pages === undefined ? "not yet" : formatNumber(pages)} in ${year}`;
                })
                .join(", ")}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
