export function formatNumber(value: number): string {
  return value.toLocaleString("en-GB");
}

/** At most one decimal place. */
export function formatDecimal(value: number): string {
  return value.toLocaleString("en-GB", { maximumFractionDigits: 1 });
}

/** A share from 0 to 1 as a percentage, with a decimal place below 10%. Never rounds something to nothing. */
export function formatPercent(share: number): string {
  const percent = share * 100;
  if (percent > 0 && percent < 0.1) return "0.1%";
  return `${percent < 10 ? formatDecimal(percent) : formatNumber(Math.floor(percent))}%`;
}

/** `count(1, "page")` is "1 page"; `count(2, "entry", "entries")` is "2 entries". */
export function count(value: number, one: string, many = `${one}s`): string {
  return `${formatNumber(value)} ${value === 1 ? one : many}`;
}

/** Reads a whole number typed by a person, or null when it is not one. */
export function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,9}$/.test(trimmed)) return null;
  return Number(trimmed);
}
