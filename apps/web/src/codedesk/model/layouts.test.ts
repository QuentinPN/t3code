import { describe, expect, it } from "vite-plus/test";

import { buildFloor, TILE_UNITS } from "./floor.ts";
import { feetOf, PERSON_SPACING, SEATED_HEIGHT, type Point } from "./geometry.ts";
import { HOME_LAYOUT, LOUNGE_LAYOUT, PROJECT_LAYOUT, type RoomLayout } from "./layouts.ts";

const tileOfPoint = ({ x, y }: Point) => ({ x: Math.floor(x), y: Math.floor(y) });

/** Whether a path goes tile to neighbouring tile, on free tiles only, from `from`. */
const walksFrom = (floor: ReturnType<typeof buildFloor>, from: Point, path: readonly Point[]) => {
  const tiles = [from, ...path].map(tileOfPoint);
  return tiles.every((tile, index) => {
    const previous = tiles[index - 1];
    const step =
      previous === undefined ||
      (Math.abs(tile.x - previous.x) <= 1 && Math.abs(tile.y - previous.y) <= 1);
    return step && floor.isFreeTile(tile.x, tile.y);
  });
};

const DOORED: ReadonlyArray<readonly [string, RoomLayout]> = [
  ["project room", PROJECT_LAYOUT],
  ["lounge", LOUNGE_LAYOUT],
];

describe("room layouts", () => {
  it.each(DOORED)(
    "reaches every seat of the %s from its door through no furniture",
    (_, layout) => {
      const floor = buildFloor(layout);
      layout.seats.forEach((_, seat) => {
        const path = floor.pathToSeat(floor.inside, seat);
        expect(path.at(-1)).toEqual(floor.seatPosition(seat));
        expect(walksFrom(floor, floor.inside, path.slice(0, -1)), `seat ${seat}`).toBe(true);
      });
    },
  );

  it.each(DOORED)("keeps the doorway of the %s clear, with a step inside", (_, layout) => {
    const floor = buildFloor(layout);
    const door = layout.door;
    expect(door).not.toBeNull();
    if (!door) return;
    for (
      let y = Math.floor(door.a0 / TILE_UNITS);
      y <= Math.floor((door.a1 - 1) / TILE_UNITS);
      y++
    ) {
      expect(floor.isFreeTile(0, y), `doorway (0, ${y})`).toBe(true);
    }
    expect(floor.isWalkable(floor.door)).toBe(true);
    expect(floor.isWalkable(floor.inside)).toBe(true);
    expect(walksFrom(floor, floor.inside, floor.pathToDoor(floor.inside))).toBe(true);
  });

  it("reaches every place to sit at home from the user's desk", () => {
    const floor = buildFloor(HOME_LAYOUT);
    const [desk, ...others] = HOME_LAYOUT.spots;
    expect(desk).toBeDefined();
    if (!desk) return;
    const start = { x: desk.u / TILE_UNITS, y: desk.v / TILE_UNITS };
    for (const spot of others) {
      const path = floor.route(start, { x: spot.u / TILE_UNITS, y: spot.v / TILE_UNITS });
      expect(walksFrom(floor, start, path), JSON.stringify(spot)).toBe(true);
    }
  });

  it.each([
    ["project room", [...PROJECT_LAYOUT.seats, ...PROJECT_LAYOUT.spots]],
    ["lounge", LOUNGE_LAYOUT.seats],
  ] as const)("seats nobody in the %s where their head would hide another's", (_, places) => {
    const feet = places.map(feetOf);
    feet.forEach((a, index) => {
      for (const b of feet.slice(index + 1)) {
        const apart = Math.abs(a.x - b.x) >= PERSON_SPACING || Math.abs(a.y - b.y) >= SEATED_HEIGHT;
        expect(apart, `${JSON.stringify(a)} and ${JSON.stringify(b)}`).toBe(true);
      }
    });
  });
});
