import { updateSettings } from "../db/actions";
import { DEFAULT_PAGE_LENGTH, formatDistance, PAGE_LENGTHS, planJourney } from "../domain/journey";
import { sumPages } from "../domain/progress";
import { count } from "../domain/text";
import { PAGE_LENGTH_IDS, type PageLength } from "../domain/types";
import { useAppData } from "./AppData";
import { Bar } from "./bookParts";
import { Field, FormError } from "./fields";
import { useSave } from "./useSave";

/** How far every page ever logged would stretch, if each were as long as the reader chooses. */
export function JourneyCard() {
  const { sessions, settings } = useAppData();
  const { error, run } = useSave();
  const pages = sumPages(sessions);
  const length = settings.pageLength ?? DEFAULT_PAGE_LENGTH;
  const imperial = PAGE_LENGTHS[length].imperial === true;
  const { metres, match, next } = planJourney(pages, length);

  return (
    <section aria-labelledby="journey" className="card space-y-3">
      <h2 id="journey" className="font-semibold">
        Your reading journey
      </h2>
      {pages === 0 ? (
        <p className="text-muted">Log some pages to set off.</p>
      ) : (
        <>
          <div>
            <p>
              <span className="text-2xl font-semibold tracking-tight">{formatDistance(metres, imperial)}</span>{" "}
              <span className="text-muted">({formatDistance(metres, !imperial)})</span>
            </p>
            {match && (
              <p>
                {match.about ? "About the same as " : "Further than "}
                <strong className="font-semibold">{match.name}</strong>, which is{" "}
                {formatDistance(match.metres, imperial)}.
              </p>
            )}
          </div>
          {next && (
            <div className="space-y-1.5">
              <Bar value={pages} max={next.atPages} label={`Pages towards ${next.name}`} />
              <p className="text-sm text-muted">
                Next: {next.name}, after {count(next.atPages - pages, "more page")}.
              </p>
            </div>
          )}
        </>
      )}
      <Field
        label="Length of one page"
        hint={`Counts ${count(pages, "page")} logged in all. Cities are measured in a straight line.`}
      >
        {(props) => (
          <select
            {...props}
            className="field"
            value={length}
            onChange={(event) => {
              const pageLength = event.target.value as PageLength;
              void run(() => updateSettings({ pageLength }));
            }}
          >
            {PAGE_LENGTH_IDS.map((id) => (
              <option key={id} value={id}>
                {PAGE_LENGTHS[id].label}
              </option>
            ))}
          </select>
        )}
      </Field>
      <FormError message={error} />
    </section>
  );
}
