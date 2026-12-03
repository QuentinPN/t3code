import { describe, expect, it } from "vite-plus/test";

import { around, type Footprint } from "../model/geometry.ts";
import { LOUNGE_LAYOUT, type RoomLayout } from "../model/layouts.ts";
import { AMBIANCES } from "./ambiances/index.ts";
import { LOUNGE_FESTIVE_SPOT, PROJECT_FESTIVE_SPOT } from "./festive.ts";
import { HOMES } from "./home/index.ts";

const overlaps = (a: Footprint, b: Footprint) =>
  a.u0 < b.u1 && b.u0 < a.u1 && a.v0 < b.v1 && b.v0 < a.v1;

const rooms: ReadonlyArray<
  readonly [string, RoomLayout, { readonly u: number; readonly v: number }]
> = [
  ...Object.values(AMBIANCES).map(
    (design) => [`the ${design.id} ambiance`, design.layout, PROJECT_FESTIVE_SPOT] as const,
  ),
  ["the lounge", LOUNGE_LAYOUT, LOUNGE_FESTIVE_SPOT],
  ...Object.values(HOMES).map(
    (design) => [`the ${design.id} home`, design.layout, design.festiveSpot] as const,
  ),
];

describe("a festival's tree, pumpkins or balloons", () => {
  it.each(rooms)("stand in a free corner of %s", (_, layout, spot) => {
    const decoration = around(spot.u, spot.v, 6, 0);
    for (const furniture of layout.furniture) expect(overlaps(decoration, furniture)).toBe(false);
    for (const place of [...layout.seats, ...layout.spots]) {
      expect(overlaps(decoration, around(place.u, place.v, 4, 0))).toBe(false);
    }
  });
});
