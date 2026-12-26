export function formatNumber(value: number): string {
  return value.toLocaleString("en-GB");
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
