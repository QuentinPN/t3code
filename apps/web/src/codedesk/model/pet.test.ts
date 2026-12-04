import { describe, expect, it } from "vite-plus/test";

import { buildFloor, TILE_UNITS } from "./floor.ts";
import { HOME_LAYOUT } from "./layouts.ts";
import { nextLine, petErrand, petGrounds } from "./pet.ts";

const grounds = petGrounds(HOME_LAYOUT);
const user = HOME_LAYOUT.spots[0] ?? { u: 0, v: 0 };
const userTile = { x: Math.floor(user.u / TILE_UNITS), y: Math.floor(user.v / TILE_UNITS) };
const ERRANDS = Array.from({ length: 400 }, (_, n) => petErrand(7, n + 1, grounds));

describe("the pet at home", () => {
  it("only goes to free tiles of the home, never where someone sits", () => {
    const floor = buildFloor(HOME_LAYOUT);
    const spots = HOME_LAYOUT.spots.map(
      ({ u, v }) => `${Math.floor(u / TILE_UNITS)},${Math.floor(v / TILE_UNITS)}`,
    );
    for (const tile of [grounds.bed, ...grounds.byUser, ...grounds.free]) {
      const [x, y] = [Math.floor(tile.x), Math.floor(tile.y)];
      expect(floor.isFreeTile(x, y), `${x},${y}`).toBe(true);
      expect(spots).not.toContain(`${x},${y}`);
    }
  });

  it("sits by the user within two tiles", () => {
    expect(grounds.byUser.length).toBeGreaterThan(0);
    for (const tile of grounds.byUser) {
      const away = Math.max(
        Math.abs(Math.floor(tile.x) - userTile.x),
        Math.abs(Math.floor(tile.y) - userTile.y),
      );
      expect(away).toBeLessThanOrEqual(2);
    }
  });

  it("now and then sleeps on its bed or sits by the user, and strolls elsewhere the rest", () => {
    const share = (match: (errand: (typeof ERRANDS)[number]) => boolean) =>
      ERRANDS.filter(match).length / ERRANDS.length;
    const asleep = share(({ to, doing }) => doing === "sleep" && to === grounds.bed);
    const byUser = share(({ to, doing }) => doing === "sit" && grounds.byUser.includes(to));
    expect(asleep).toBeGreaterThan(0.15);
    expect(asleep).toBeLessThan(0.35);
    expect(byUser).toBeGreaterThan(0.25);
    expect(share(({ doing }) => doing === "wash")).toBeGreaterThan(0);
  });

  it("does the same on the same errand of the same pet", () => {
    expect(Array.from({ length: 400 }, (_, n) => petErrand(7, n + 1, grounds))).toEqual(ERRANDS);
  });
});

describe("the pet's next line", () => {
  const ROLLS = [0, 0.2, 0.4, 0.6, 0.8, 0.999];

  it.each([0, 1, 2, 3])("after line %i, may say any of the 3 others and never it again", (said) => {
    const next = new Set(ROLLS.map((roll) => nextLine(said, 4, roll)));
    expect([...next].toSorted()).toEqual([0, 1, 2, 3].filter((line) => line !== said));
  });

  it("may start with any line", () => {
    expect(new Set(ROLLS.map((roll) => nextLine(null, 4, roll)))).toEqual(new Set([0, 1, 2, 3]));
  });
});
