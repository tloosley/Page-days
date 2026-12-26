import type { PageLength } from "./types";

const FOOT = 0.3048;
const MILE = 1609.344;

/** In metres. A standard British paperback is 198 mm tall. */
export const PAGE_LENGTHS: Record<PageLength, { label: string; metres: number; imperial?: boolean }> = {
  paper: { label: "A paperback page (19.8 cm)", metres: 0.198 },
  foot: { label: "1 foot", metres: FOOT, imperial: true },
  metre: { label: "1 metre", metres: 1 },
  "100-metres": { label: "100 metres", metres: 100 },
  kilometre: { label: "1 kilometre", metres: 1000 },
  mile: { label: "1 mile", metres: MILE, imperial: true },
};

export const DEFAULT_PAGE_LENGTH: PageLength = "mile";

interface Landmark {
  name: string;
  metres: number;
}

const km = (name: string, kilometres: number): Landmark => ({ name, metres: kilometres * 1000 });

/** Shortest first. Distances between cities are in a straight line, from centre to centre. */
export const LANDMARKS: readonly Landmark[] = [
  { name: "the height of a front door", metres: 1.98 },
  { name: "the length of a classic Mini", metres: 3.05 },
  { name: "the width of a football goal", metres: 7.32 },
  { name: "the length of a double-decker bus", metres: 11.2 },
  { name: "the length of a cricket pitch", metres: 20.12 },
  { name: "the length of an Olympic swimming pool", metres: 50 },
  { name: "the length of a football pitch", metres: 105 },
  { name: "the height of the Shard", metres: 310 },
  { name: "the height of the Burj Khalifa", metres: 828 },
  { name: "the height of Ben Nevis", metres: 1345 },
  km("a parkrun", 5),
  km("the height of Mount Everest", 8.849),
  km("a half marathon", 21.0975),
  km("a marathon", 42.195),
  km("London to Brighton", 76),
  km("London to Birmingham", 163),
  km("London to Cardiff", 211),
  km("London to Manchester", 262),
  km("London to Paris", 344),
  km("London to Dublin", 463),
  km("London to Edinburgh", 534),
  km("London to Zurich", 776),
  km("London to Berlin", 932),
  km("London to Barcelona", 1139),
  km("London to Rome", 1434),
  km("London to Athens", 2392),
  km("London to Istanbul", 2501),
  km("London to Cairo", 3511),
  km("London to New York", 5570),
  km("London to Delhi", 6711),
  km("London to Beijing", 8141),
  km("London to Tokyo", 9559),
  km("London to Singapore", 10848),
  km("London to Sydney", 16994),
  km("once around the world", 40075),
  km("twice around the world", 80150),
  km("five times around the world", 200375),
  km("the Earth to the Moon", 384400),
  km("the Earth to the Moon and back", 768800),
];

/** Counts as about the same when within this share of it. */
const CLOSE = 0.05;

export interface Journey {
  metres: number;
  /** The best match so far: one about this long, or else the longest one passed. */
  match?: Landmark & { about: boolean };
  next?: Landmark & { atPages: number };
}

export function planJourney(pages: number, length: PageLength): Journey {
  const pageMetres = PAGE_LENGTHS[length].metres;
  const metres = pages * pageMetres;
  const index = LANDMARKS.findLastIndex((landmark) => landmark.metres * (1 - CLOSE) <= metres);
  const match = LANDMARKS[index];
  const next = LANDMARKS[index + 1];
  return {
    metres,
    match: match && { ...match, about: metres <= match.metres * (1 + CLOSE) },
    next: next && { ...next, atPages: Math.ceil(next.metres / pageMetres) },
  };
}

function withUnit(value: number, one: string, many = one): string {
  const text = value.toLocaleString("en-GB", { maximumFractionDigits: value < 100 ? 1 : 0 });
  return `${text} ${text === "1" ? one : many}`;
}

export function formatDistance(metres: number, imperial: boolean): string {
  if (imperial) {
    return metres < MILE
      ? withUnit(metres / FOOT, "foot", "feet")
      : withUnit(metres / MILE, "mile", "miles");
  }
  if (metres > 0 && metres < 1) return withUnit(metres * 100, "cm");
  return metres < 1000 ? withUnit(metres, "m") : withUnit(metres / 1000, "km");
}
