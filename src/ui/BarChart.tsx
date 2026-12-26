import { useId } from "react";
import { count, formatNumber } from "../domain/text";

/**
 * Horizontal bars, so that every value can be printed in full beside its bar
 * even at 320px. Nothing depends on hovering or on colour.
 */
export function BarChart({
  title,
  bars,
}: {
  title: string;
  bars: readonly { label: string; value: number }[];
}) {
  const id = useId();
  const max = Math.max(1, ...bars.map((bar) => bar.value));
  return (
    <section aria-labelledby={id} className="card">
      <h2 id={id} className="mb-3 font-semibold">
        {title}
      </h2>
      <ul className="space-y-1.5">
        {bars.map(({ label, value }) => (
          <li key={label} className="flex items-center gap-2 text-sm">
            <span className="w-9 shrink-0 text-muted">{label.slice(0, 3)}</span>
            {/* The value sits at the bar's tip, and the bar leaves room for it at full width. */}
            <span aria-hidden="true" className="flex min-w-0 flex-1 items-center gap-2 border-l border-line">
              <span
                className="h-4 rounded-r bg-accent"
                style={{ width: `calc((100% - 4rem) * ${value / max})` }}
              />
              <span className="tabular-nums">{formatNumber(value)}</span>
            </span>
            <span className="sr-only">{count(value, "page")}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
