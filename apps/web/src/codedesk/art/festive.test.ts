import { describe, expect, it } from "vite-plus/test";

import type { Festival } from "../model/festivals.ts";
import { around, iso, type Footprint } from "../model/geometry.ts";
import { LOUNGE_LAYOUT, type RoomLayout } from "../model/layouts.ts";
import { AMBIANCES } from "./ambiances/index.ts";
import { cozyDepth, type Standing } from "./decor.ts";
import { LOUNGE_FESTIVE_SPOT, PROJECT_FESTIVE_SPOT } from "./festive.ts";
import { HOMES } from "./home/index.ts";
import { loungeLayers } from "./lounge.ts";
import { FESTIVE_PALETTE as F } from "./palettes/festive.ts";
import { roomGrid, type PixelGrid } from "./pixels.ts";
import { projectLayers } from "./roomArt.ts";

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

describe("a Christmas tree", () => {
  const roomsLaidOut: ReadonlyArray<
    readonly [
      string,
      (festival: Festival | null) => { back: PixelGrid; pieces: readonly Standing[] },
      { readonly u: number; readonly v: number },
    ]
  > = [
    [
      "a project room",
      (festival) => projectLayers(AMBIANCES.office, true, "day", festival),
      PROJECT_FESTIVE_SPOT,
    ],
    ["the lounge", (festival) => loungeLayers("day", festival), LOUNGE_FESTIVE_SPOT],
  ];

  // Painted into the back layer, it would sit under everyone walking behind it.
  it.each(roomsLaidOut)("in %s covers whoever walks behind its spot", (_, layers, spot) => {
    const foot = iso(spot.u, spot.v);
    const star = { x: foot.x, y: foot.y - 41 };
    const christmas = layers("christmas");
    expect(christmas.back.get(star.x, star.y)).toBe(layers(null).back.get(star.x, star.y));
    const tree = roomGrid();
    for (const piece of christmas.pieces) {
      if (piece.depth === cozyDepth(spot.u, spot.v)) piece.paint(tree);
    }
    expect(tree.get(star.x, star.y)).toBe(F.gold);
  });
});
