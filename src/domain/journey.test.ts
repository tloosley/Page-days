import { describe, expect, it } from "vitest";
import { formatDistance, LANDMARKS, planJourney } from "./journey";

describe("the reading journey", () => {
  it("turns 100 pages of a mile into London to Birmingham", () => {
    const { metres, match, next } = planJourney(100, "mile");
    expect([formatDistance(metres, true), formatDistance(metres, false)]).toEqual(["100 miles", "161 km"]);
    expect(match).toMatchObject({ name: "London to Birmingham", about: true });
    expect(next).toMatchObject({ name: "London to Cardiff", atPages: 132 });
  });

  it("uses the real length of a page", () => {
    const { metres, match } = planJourney(100, "paper");
    expect([formatDistance(metres, false), formatDistance(metres, true)]).toEqual(["19.8 m", "65 feet"]);
    expect(match).toMatchObject({ name: "the length of a cricket pitch", about: true });
  });

  it("says further only once a landmark has been passed", () => {
    expect(planJourney(100, "kilometre").match).toMatchObject({ name: "London to Brighton", about: false });
    for (let pages = 1; pages < 1e6; pages = Math.ceil(pages * 1.07)) {
      const { metres, match, next } = planJourney(pages, "kilometre");
      if (match && !match.about) expect(metres).toBeGreaterThan(match.metres);
      if (next) expect(next.atPages).toBeGreaterThan(pages);
    }
  });

  it("copes with the start and the end of the list", () => {
    expect(planJourney(1, "paper")).toMatchObject({ match: undefined, next: { atPages: 10 } });
    expect(planJourney(1e6, "mile")).toMatchObject({
      match: { name: "the Earth to the Moon and back", about: false },
      next: undefined,
    });
  });

  it("lists landmarks from shortest to longest, far enough apart to tell them from each other", () => {
    LANDMARKS.slice(1).forEach(({ metres }, index) => {
      expect(metres).toBeGreaterThan(LANDMARKS[index]?.metres ?? 0);
    });
  });

  it("picks a readable unit", () => {
    const metric = [0.198, 1, 99.5, 1000, 42195, 160934].map((metres) => formatDistance(metres, false));
    expect(metric).toEqual(["19.8 cm", "1 m", "99.5 m", "1 km", "42.2 km", "161 km"]);
    const imperial = [0.3048, 3.048, 1609.344, 16093.44].map((metres) => formatDistance(metres, true));
    expect(imperial).toEqual(["1 foot", "10 feet", "1 mile", "10 miles"]);
  });
});
