// Derived from OpenSpace src/room/cozy/ambiance/ambiance.test.ts (MIT, see ../../NOTICE).
import { describe, expect, it } from "vite-plus/test";

import { buildFloor, TILE_UNITS, type Floor } from "../../model/floor.ts";
import {
  DESK_COUNT,
  PERSON_SPACING,
  SEATED_HEIGHT,
  feetOf,
  type Point,
} from "../../model/geometry.ts";
import { roomGrid, wallPoint } from "../pixels.ts";
import { AMBIANCES } from "./index.ts";

const tileOfPoint = ({ x, y }: Point) => ({ x: Math.floor(x), y: Math.floor(y) });

const walksFrom = (floor: Floor, from: Point, path: readonly Point[]) => {
  const tiles = [from, ...path].map(tileOfPoint);
  return tiles.every((tile, index) => {
    const previous = tiles[index - 1];
    const step =
      previous === undefined ||
      (Math.abs(tile.x - previous.x) <= 1 && Math.abs(tile.y - previous.y) <= 1);
    return step && floor.isFreeTile(tile.x, tile.y);
  });
};

const designs = Object.values(AMBIANCES).map((design) => [design.id, design] as const);

describe.each(designs)("the %s ambiance", (_, design) => {
  const { layout } = design;

  it("gives a project room its full count of desks, one seat each", () => {
    expect(layout.desks).toHaveLength(DESK_COUNT);
    expect(layout.seats).toHaveLength(DESK_COUNT);
  });

  it("reaches every seat from the door through no furniture", () => {
    const floor = buildFloor(layout);
    layout.seats.forEach((_, seat) => {
      const path = floor.pathToSeat(floor.inside, seat);
      expect(path.at(-1)).toEqual(floor.seatPosition(seat));
      expect(walksFrom(floor, floor.inside, path.slice(0, -1)), `seat ${seat}`).toBe(true);
    });
  });

  it("keeps its doorway clear", () => {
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
  });

  it("draws its door where people come in", () => {
    const door = layout.door;
    expect(door).not.toBeNull();
    if (!door) return;
    const grid = roomGrid();
    design.paintDoor(grid);
    const [x, y] = wallPoint("left", (door.a0 + door.a1) / 2, door.height / 2);
    expect(grid.get(Math.round(x), Math.round(y))).not.toBeNull();
  });

  it("seats nobody where their head would hide another's", () => {
    const feet = [...layout.seats, ...layout.spots].map(feetOf);
    feet.forEach((a, index) => {
      for (const b of feet.slice(index + 1)) {
        const apart = Math.abs(a.x - b.x) >= PERSON_SPACING || Math.abs(a.y - b.y) >= SEATED_HEIGHT;
        expect(apart, `${JSON.stringify(a)} and ${JSON.stringify(b)}`).toBe(true);
      }
    });
  });
});
