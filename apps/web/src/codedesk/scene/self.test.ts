import { describe, expect, it } from "vite-plus/test";

import { TILE_UNITS } from "../model/floor.ts";
import { feetOf, iso } from "../model/geometry.ts";
import { HOME_LAYOUT, LOUNGE_LAYOUT, PROJECT_LAYOUT } from "../model/layouts.ts";
import { floorOf } from "./actors.ts";
import { isGone, leaveSelf, seatOf, selfIn, sendSelf, stepSelf, type SelfActor } from "./self.ts";

const FRAME = 1000 / 12;

function walkOut(self: SelfActor, forMs = 20_000) {
  for (let time = 0; time < forMs && self.path.length > 0; time += FRAME) {
    stepSelf(self, FRAME, false);
  }
}

/** A tile of the floor nobody sits on and the user can walk to. */
function freeTileOf(layout: typeof PROJECT_LAYOUT) {
  const floor = floorOf(layout);
  for (let x = 2; x < 14; x++) {
    for (let y = 2; y < 14; y++) {
      const tile = { x: x + 0.5, y: y + 0.5 };
      const sat = [...layout.seats, ...layout.spots].some(
        ({ u, v }) => Math.floor(u / TILE_UNITS) === x && Math.floor(v / TILE_UNITS) === y,
      );
      if (!sat && floor.isWalkable(tile)) return tile;
    }
  }
  throw new Error("no free tile");
}

describe("the user in a zoomed room", () => {
  it("sits at their desk at home", () => {
    const self = selfIn(null, "home", HOME_LAYOUT, true);
    expect(seatOf(self)).toBe(HOME_LAYOUT.spots[0]);
  });

  it("comes into another room standing, through its door", () => {
    const self = selfIn(null, "env:app", PROJECT_LAYOUT, false);
    const floor = floorOf(PROJECT_LAYOUT);
    expect({ x: self.x, y: self.y }).toEqual(floor.door);
    walkOut(self);
    expect({ x: self.x, y: self.y }).toEqual(floor.inside);
    expect(seatOf(self)).toBeNull();
  });

  it("stays where it walked while the same room is shown, and starts over in another", () => {
    const self = selfIn(null, "env:app", PROJECT_LAYOUT, false);
    walkOut(self);
    expect(selfIn(self, "env:app", PROJECT_LAYOUT, false)).toBe(self);
    expect(selfIn(self, "home", HOME_LAYOUT, true)).not.toBe(self);
  });

  it("walks to a clicked floor tile, standing there", () => {
    const self = selfIn(null, "home", HOME_LAYOUT, true);
    const tile = freeTileOf(HOME_LAYOUT);
    expect(sendSelf(self, iso(tile.x * TILE_UNITS, tile.y * TILE_UNITS), new Set(), false)).toBe(
      true,
    );
    walkOut(self);
    expect({ x: self.x, y: self.y }).toEqual(tile);
    expect(seatOf(self)).toBeNull();
  });

  it("sits on a clicked spot, and back at their desk", () => {
    const self = selfIn(null, "home", HOME_LAYOUT, true);
    const bed = HOME_LAYOUT.spots[1]!;
    expect(sendSelf(self, feetOf(bed), new Set(), false)).toBe(true);
    walkOut(self);
    expect(seatOf(self)).toBe(bed);
    expect(self.direction).toBe(bed.direction);
    expect(sendSelf(self, feetOf(HOME_LAYOUT.spots[0]!), new Set(), false)).toBe(true);
    walkOut(self);
    expect(seatOf(self)).toBe(HOME_LAYOUT.spots[0]);
  });

  it("sits on a spot clicked a little beside it", () => {
    const self = selfIn(null, "env:app", PROJECT_LAYOUT, false);
    walkOut(self);
    const couch = PROJECT_LAYOUT.spots[0]!;
    const { x, y } = feetOf(couch);
    sendSelf(self, { x: x + 3, y: y + 4 }, new Set(), false);
    walkOut(self);
    expect(seatOf(self)).toBe(couch);
  });

  it("leaves a taken spot to whoever sits on it", () => {
    const self = selfIn(null, "lounge", LOUNGE_LAYOUT, false);
    walkOut(self);
    const seat = LOUNGE_LAYOUT.spots[0]!;
    sendSelf(self, feetOf(seat), new Set([0]), false);
    walkOut(self);
    expect(seatOf(self)).toBeNull();
  });

  it("does not walk into the furniture", () => {
    const self = selfIn(null, "home", HOME_LAYOUT, true);
    // Under the desk along the back wall.
    expect(sendSelf(self, iso(70, 10), new Set(), false)).toBe(false);
    expect(seatOf(self)).toBe(HOME_LAYOUT.spots[0]);
  });

  it("walks out through the door, and stays when sent elsewhere on the way", () => {
    const self = selfIn(null, "env:app", PROJECT_LAYOUT, false);
    walkOut(self);
    const tile = freeTileOf(PROJECT_LAYOUT);
    sendSelf(self, iso(tile.x * TILE_UNITS, tile.y * TILE_UNITS), new Set(), false);
    walkOut(self);
    expect(leaveSelf(self)).toBe(true);
    expect(isGone(self)).toBe(false);
    sendSelf(self, iso(tile.x * TILE_UNITS, tile.y * TILE_UNITS), new Set(), false);
    walkOut(self);
    expect(isGone(self)).toBe(false);
    leaveSelf(self);
    walkOut(self);
    expect(isGone(self)).toBe(true);
    expect({ x: self.x, y: self.y }).toEqual(floorOf(PROJECT_LAYOUT).door);
  });

  it("has no door to leave by at home", () => {
    expect(leaveSelf(selfIn(null, "home", HOME_LAYOUT, true))).toBe(false);
  });

  it("gets there at once with reduced motion", () => {
    const self = selfIn(null, "home", HOME_LAYOUT, true);
    const bed = HOME_LAYOUT.spots[1]!;
    sendSelf(self, feetOf(bed), new Set(), true);
    expect(seatOf(self)).toBe(bed);
  });
});
