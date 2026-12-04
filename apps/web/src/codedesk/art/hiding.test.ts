import { describe, expect, it } from "vite-plus/test";

import { TILE_UNITS, buildFloor, hides } from "../model/floor.ts";
import { iso, type Footprint } from "../model/geometry.ts";
import { LOUNGE_LAYOUT, type RoomLayout } from "../model/layouts.ts";
import { AMBIANCES } from "./ambiances/index.ts";
import type { Standing } from "./decor.ts";
import { cutOuts } from "./hiding.ts";
import { HOMES } from "./home/index.ts";
import { loungeLayers } from "./lounge.ts";
import { roomGrid, type PixelGrid } from "./pixels.ts";
import { homeLayers, projectLayers } from "./roomArt.ts";

const cutsIn = (layers: { back: PixelGrid; floor: readonly Standing[] }, layout: RoomLayout) =>
  cutOuts(layers.back, layers.floor, layout.furniture, (grid) => grid);

describe("what stands in front of someone walking a home", () => {
  const loft = homeLayers(HOMES.loft, "day", null);
  // The coffee table's top, by its far edge.
  const top = iso(42, 90, 10);

  it("covers the pet walking behind the coffee table with the table", () => {
    const front = cutsIn(loft, HOMES.loft.layout)(44, 84);
    expect(front?.get(top.x, top.y)).toBe(loft.back.get(top.x, top.y));
  });

  it("leaves the pet walking in front of the coffee table over it", () => {
    expect(cutsIn(loft, HOMES.loft.layout)(44, 108)?.get(top.x, top.y) ?? null).toBeNull();
  });

  it("leaves the pet up on its bed over it", () => {
    const { petBed } = HOMES.studio;
    const paws = iso(petBed.u, petBed.v, petBed.z);
    const front = cutsIn(homeLayers(HOMES.studio, "day", null), HOMES.studio.layout)(
      petBed.u,
      petBed.v,
    );
    expect(front?.get(paws.x, paws.y - 1) ?? null).toBeNull();
  });
});

const kits: ReadonlyArray<
  readonly [
    string,
    RoomLayout,
    { back: PixelGrid; floor: readonly Standing[]; pieces: readonly Standing[] },
  ]
> = [
  ...Object.values(AMBIANCES).map(
    (design) =>
      [`the ${design.id} ambiance`, design.layout, projectLayers(design, true, "day")] as const,
  ),
  ["the lounge", LOUNGE_LAYOUT, loungeLayers("day", null)],
  ...Object.values(HOMES).map((design) => {
    const layers = homeLayers(design, "day", null);
    const chairBack = design.chairBack;
    const pieces = chairBack ? [{ depth: 0, paint: chairBack }] : [];
    return [`the ${design.id} home`, design.layout, { ...layers, pieces }] as const;
  }),
];

/** A pixel inside what stands on `box`, halfway up. */
const insideOf = ({ u0, u1, v0, v1, height }: Footprint) =>
  iso((u0 + u1) / 2, (v0 + v1) / 2, Math.floor(height / 2));

/** On the tiles just behind `box`: along both sides of the floor, along u, along v. */
const behind = ({ u0, u1, v0, v1 }: Footprint) => [
  { u: u0 - 1, v: v0 - 1 },
  { u: u0 - 1, v: (v0 + v1) / 2 },
  { u: (u0 + u1) / 2, v: v0 - 1 },
];

describe.each(kits)("%s", (_, layout, layers) => {
  // Its footprints are what people walk round: what stands there must hide whoever walks behind it.
  it("hides whoever walks behind each thing people walk round, or draws it among them", () => {
    const floor = buildFloor(layout);
    const frontOf = cutsIn(layers, layout);
    const pieces = roomGrid();
    for (const piece of layers.pieces) piece.paint(pieces);
    let probed = 0;
    for (const box of layout.furniture) {
      const { x, y } = insideOf(box);
      for (const probe of behind(box)) {
        const x0 = Math.floor(probe.u / TILE_UNITS);
        const y0 = Math.floor(probe.v / TILE_UNITS);
        const [u, v] = [(x0 + 0.5) * TILE_UNITS, (y0 + 0.5) * TILE_UNITS];
        if (!floor.isFreeTile(x0, y0) || !hides(box, u, v)) continue;
        const hidden = frontOf(u, v)?.get(x, y) ?? pieces.get(x, y);
        expect(hidden, `${JSON.stringify(box)} from (${u}, ${v})`).not.toBeNull();
        probed++;
      }
    }
    expect(probed).toBeGreaterThan(0);
  });
});
