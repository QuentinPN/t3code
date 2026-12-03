// Derived from OpenSpace src/room/cozy/festive.ts (MIT, see ../NOTICE): what the rooms put up for
// a festival, painted once with their art: along the top of both walls bunting, a pine garland
// with its bulbs, red lanterns or a string of hearts, a cobweb at Halloween; in a free corner of
// the floor a tree, pumpkins, balloons or a basket of eggs. And the cake on a birthday's desk.
import type { Desk, Point } from "../model/geometry.ts";
import { ROOM_UNITS, WALL_HEIGHT, iso } from "../model/geometry.ts";
import type { Festival } from "../model/festivals.ts";
import { art, cozyDepth, standing, type Standing } from "./decor.ts";
import { FESTIVE_PALETTE as F } from "./palettes/festive.ts";
import { PixelGrid, gridCanvas, wallEllipse, wallPatch, wallPixel, type Wall } from "./pixels.ts";

const Y = F.halloween;

type WallDecor =
  | { readonly kind: "bunting"; readonly flags: readonly string[]; readonly string: string }
  | { readonly kind: "pine" | "lanterns" | "hearts" };
type FloorDecor =
  | { readonly kind: "tree" | "pumpkins" | "eggs" }
  | { readonly kind: "balloons"; readonly colours: readonly string[] };

interface FestiveDecor {
  readonly walls: WallDecor;
  readonly floor?: FloorDecor;
  readonly cobweb?: boolean;
}

const bunting = (flags: readonly string[], string: string = F.white): WallDecor => ({
  kind: "bunting",
  flags,
  string,
});

const FESTIVE_DECOR: Readonly<Record<Festival, FestiveDecor>> = {
  newYear: {
    walls: bunting([F.gold, F.silver, F.black], F.goldDark),
    floor: { kind: "balloons", colours: [F.gold, F.silver, F.gold] },
  },
  epiphany: { walls: bunting([F.gold, F.blue, F.white], F.goldDark) },
  chineseNewYear: { walls: { kind: "lanterns" } },
  candlemas: { walls: bunting([F.crepe, F.gold, F.crepeDark], F.trunk) },
  valentine: { walls: { kind: "hearts" } },
  songkran: { walls: bunting([F.red, F.gold, F.blue, F.green, F.pink]) },
  easter: { walls: bunting(F.eggs), floor: { kind: "eggs" } },
  mayDay: { walls: bunting([F.lily, F.leaf], F.leaf) },
  music: { walls: bunting([F.black, F.red, F.white], F.black) },
  bastille: { walls: bunting(F.tricolor) },
  summer: { walls: bunting([F.gold, F.blue, F.white, F.kumquat]) },
  birthday: { walls: bunting(F.balloons), floor: { kind: "balloons", colours: F.balloons } },
  halloween: {
    walls: bunting([Y.pumpkin, F.black, Y.bulbPurple], Y.wire),
    floor: { kind: "pumpkins" },
    cobweb: true,
  },
  christmas: { walls: { kind: "pine" }, floor: { kind: "tree" } },
};

/** What a festival's decorations shine with: never darkened by a room's light. */
export const FESTIVE_GLOW: readonly string[] = [...F.bulbs, Y.glow, F.lanternGlow, F.flame];

/** A free corner of a project room's floor (by the water cooler) and of the lounge's. */
export const PROJECT_FESTIVE_SPOT = { u: 100, v: 8 } as const;
export const LOUNGE_FESTIVE_SPOT = { u: 118, v: 84 } as const;

const WALLS: readonly Wall[] = ["left", "right"];
/** The string along the top of the walls: hooked every SPAN units, sagging between. */
const SPAN = 30;
const stringAt = (a: number, top: number, sag: number) =>
  Math.round(top - sag * Math.sin(Math.PI * (((a - 2) % SPAN) / SPAN)));

function paintBunting(grid: PixelGrid, flags: readonly string[], string: string) {
  const top = WALL_HEIGHT - 5;
  for (const wall of WALLS) {
    for (let a = 2; a < ROOM_UNITS - 2; a++) wallPixel(grid, wall, a, stringAt(a, top, 4), string);
    for (let a = 6, index = 0; a < ROOM_UNITS - 4; a += 6, index++) {
      const z = stringAt(a, top, 4);
      const colour = flags[index % flags.length] ?? string;
      [2, 2, 1, 1, 0].forEach((half, down) => {
        wallPatch(grid, wall, a - half, a + half + 1, z - 1 - down, z - down, colour);
      });
    }
  }
}

function paintPine(grid: PixelGrid) {
  const top = WALL_HEIGHT - 4;
  for (const wall of WALLS) {
    for (let a = 2; a < ROOM_UNITS - 2; a++) {
      const z = stringAt(a, top, 5);
      for (let dz = -2; dz <= 1; dz++) {
        wallPixel(grid, wall, a, z + dz, (a * 3 + dz * 5 + 70) % 7 < 3 ? F.pineDark : F.pine);
      }
    }
    for (let a = 5, index = 0; a < ROOM_UNITS - 3; a += 7, index++) {
      const z = stringAt(a, top, 5) - 3;
      wallPatch(grid, wall, a, a + 2, z - 1, z + 1, F.bulbs[index % F.bulbs.length] ?? F.gold);
    }
  }
}

function paintLanterns(grid: PixelGrid) {
  for (const wall of WALLS) {
    for (const a of [26, 64, 102]) {
      wallPatch(grid, wall, a, a + 1, 82, WALL_HEIGHT, F.gold);
      wallEllipse(grid, wall, a + 0.5, 76, 5, 6, F.lantern);
      wallEllipse(grid, wall, a - 0.8, 77, 2, 3, F.lanternGlow);
      wallPatch(grid, wall, a - 3, a + 4, 81, 83, F.gold);
      wallPatch(grid, wall, a - 3, a + 4, 69, 71, F.gold);
      wallPatch(grid, wall, a, a + 1, 63, 69, F.gold);
    }
  }
}

const HEART = [".h.h.", "hhhhh", "hhhhh", ".hhh.", "..h.."];

function paintHearts(grid: PixelGrid) {
  const top = WALL_HEIGHT - 5;
  for (const wall of WALLS) {
    for (let a = 2; a < ROOM_UNITS - 2; a++) wallPixel(grid, wall, a, stringAt(a, top, 4), F.rose);
    for (let a = 8, index = 0; a < ROOM_UNITS - 6; a += 10, index++) {
      const z = stringAt(a, top, 4) - 1;
      const colour = index % 2 ? F.pink : F.heart;
      HEART.forEach((row, down) => {
        [...row].forEach((letter, across) => {
          if (letter === "h") wallPixel(grid, wall, a - 2 + across, z - down, colour);
        });
      });
    }
  }
}

/** A cobweb in the corner where the two walls meet, under the ceiling. */
function paintCobweb(grid: PixelGrid) {
  for (const wall of WALLS) {
    for (const slope of [0.35, 1, 2.6]) {
      const length = Math.sqrt(1 + slope * slope);
      for (let step = 0; step < 16; step++) {
        const a = Math.round(step / length);
        const z = WALL_HEIGHT - 1 - Math.round((step * slope) / length);
        wallPixel(grid, wall, a, z, Y.web);
      }
    }
    for (const radius of [6, 11]) {
      for (let angle = 0; angle <= 90; angle += 9) {
        const turn = (angle * Math.PI) / 180;
        const a = Math.round(Math.sin(turn) * radius);
        wallPixel(grid, wall, a, WALL_HEIGHT - 1 - Math.round(Math.cos(turn) * radius), Y.web);
      }
    }
  }
}

/** The festival's decorations along the top of both walls (and a cobweb at Halloween). */
export function paintFestiveWalls(grid: PixelGrid, festival: Festival) {
  const { walls, cobweb } = FESTIVE_DECOR[festival];
  if (walls.kind === "bunting") paintBunting(grid, walls.flags, walls.string);
  else if (walls.kind === "pine") paintPine(grid);
  else if (walls.kind === "lanterns") paintLanterns(grid);
  else paintHearts(grid);
  if (cobweb) paintCobweb(grid);
}

function paintTree(grid: PixelGrid, x: number, y: number) {
  const [potLight, pot, potShade] = F.treePot;
  art(grid, (layer) => {
    layer.rect(x - 5, y - 7, 11, 7, pot);
    layer.rect(x - 5, y - 7, 3, 7, potLight);
    layer.rect(x + 3, y - 7, 3, 7, potShade);
    layer.rect(x - 6, y - 8, 13, 2, potLight);
  });
  art(grid, (layer) => {
    layer.rect(x - 1, y - 12, 3, 5, F.trunk);
    for (const [bottom, half, height] of [
      [11, 13, 10],
      [18, 11, 10],
      [25, 8, 9],
      [31, 5, 8],
    ] as const) {
      for (let row = 0; row < height; row++) {
        const width = Math.round((half * (row + 1)) / height);
        for (let dx = -width; dx <= width; dx++) {
          layer.set(x + dx, y - bottom - height + 1 + row, dx > width / 3 ? F.pineDark : F.pine);
        }
      }
    }
  });
  const baubles = [
    [-6, 14],
    [5, 16],
    [-3, 22],
    [3, 25],
    [0, 31],
  ] as const;
  baubles.forEach(([dx, dy], index) => {
    const colour = F.bulbs[index % F.bulbs.length] ?? F.gold;
    grid.set(x + dx, y - dy, colour);
    grid.set(x + dx + 1, y - dy, colour);
  });
  art(grid, (layer) =>
    layer.pattern(x - 2, y - 42, ["..g..", ".ggg.", "ggggg", ".g.g."], { g: F.gold }),
  );
}

function paintPumpkin(grid: PixelGrid, x: number, y: number, size: number) {
  art(grid, (layer) => {
    layer.ellipse(x, y - size, size * 1.4, size, Y.pumpkinDark);
    layer.ellipse(x - 0.6, y - size - 0.4, size * 1.2, size * 0.85, Y.pumpkin, [Y.pumpkinDark]);
    layer.rect(x - 1, y - size * 2 - 2, 2, 3, Y.stem);
  });
  const eyes = Math.round(y - size - 1);
  const mouth = Math.round(y - size + 1);
  grid.points(
    [
      [x - 3, eyes],
      [x + 2, eyes],
      [x - 2, mouth],
      [x - 1, mouth],
      [x, mouth],
      [x + 1, mouth],
    ],
    Y.glow,
  );
}

/** A balloon on its string from (x, y), its top `rise` pixels up. */
function paintBalloon(
  grid: PixelGrid,
  x: number,
  y: number,
  dx: number,
  rise: number,
  colour: string,
) {
  grid.line(x, y, x + dx, y - rise + 6, F.string);
  art(grid, (layer) => {
    layer.ellipse(x + dx, y - rise, 4.5, 5.5, colour);
    layer.set(x + dx, y - rise + 6, colour);
  });
  grid.set(x + dx - 2, y - rise - 2, F.balloonShine);
}

function paintBalloons(grid: PixelGrid, x: number, y: number, colours: readonly string[]) {
  art(grid, (layer) => {
    layer.rect(x - 2, y - 3, 5, 3, F.gold);
    layer.rect(x - 2, y - 3, 5, 1, F.goldDark);
  });
  const tops = [
    [-6, 40],
    [5, 44],
    [0, 33],
  ] as const;
  tops.forEach(([dx, rise], index) => {
    paintBalloon(grid, x, y - 3, dx, rise - 3, colours[index % colours.length] ?? F.gold);
  });
}

function paintEggs(grid: PixelGrid, x: number, y: number) {
  const [rim, basket, weave] = F.basket;
  art(grid, (layer) => {
    for (let dx = -9; dx <= 9; dx++) {
      layer.set(x + dx, y - 12 - Math.round(Math.sqrt(Math.max(0, 81 - dx * dx)) / 2), rim);
    }
  });
  F.eggs.slice(0, 4).forEach((colour, index) => {
    art(grid, (layer) => layer.ellipse(x - 6 + index * 4, y - 8 - (index % 2), 2, 2.8, colour));
  });
  art(grid, (layer) => {
    layer.ellipse(x, y - 3, 9, 4, basket);
    layer.rect(x - 9, y - 6, 19, 3, basket);
    for (let dx = -8; dx <= 8; dx += 3) layer.set(x + dx, y - 4, weave);
    layer.rect(x - 8, y - 7, 17, 1, F.grass);
  });
}

/** The festival's tree, pumpkins, balloons or eggs standing at (u, v), if it has one. */
export function paintFestiveFloor(grid: PixelGrid, festival: Festival, u: number, v: number) {
  const floor = FESTIVE_DECOR[festival].floor;
  if (!floor) return;
  const { x, y } = iso(u, v);
  if (floor.kind === "tree") paintTree(grid, x, y);
  else if (floor.kind === "pumpkins") {
    paintPumpkin(grid, x - 7, y - 2, 4);
    paintPumpkin(grid, x + 6, y - 1, 3);
    paintPumpkin(grid, x, y + 3, 5);
  } else if (floor.kind === "balloons") paintBalloons(grid, x, y, floor.colours);
  else paintEggs(grid, x, y);
}

/** The festival's floor decoration at `spot`, standing among a room's furniture. */
export const festiveStanding = (
  festival: Festival | null,
  spot: { readonly u: number; readonly v: number },
): Standing[] =>
  festival && FESTIVE_DECOR[festival].floor
    ? [
        standing(spot.u, spot.u, spot.v, spot.v, (grid) =>
          paintFestiveFloor(grid, festival, spot.u, spot.v),
        ),
      ]
    : [];

/* A birthday's cake, a candle lit on it and a balloon tied to it, standing on a desk. */

let treat: { readonly canvas: HTMLCanvasElement; readonly x0: number; readonly y0: number } | null =
  null;

function treatGrid() {
  const grid = new PixelGrid(-12, -34, 24, 36);
  paintBalloon(grid, 3, -2, 4, 22, F.balloons[0]);
  art(grid, (layer) => {
    layer.ellipse(0, -2, 5, 2, F.cake);
    layer.rect(-5, -6, 11, 4, F.cake);
    layer.ellipse(0, -6, 5, 2, F.icing);
    layer.rect(-5, -5, 11, 1, F.icing);
  });
  art(grid, (layer) => layer.rect(0, -11, 1, 3, F.candle));
  grid.set(0, -12, F.flame);
  return grid;
}

/** The cake standing at (x, y) on screen, drawn from a canvas made once. */
export function paintTreat(context: CanvasRenderingContext2D, at: Point) {
  if (!treat) {
    const grid = treatGrid();
    treat = { canvas: gridCanvas(grid), x0: grid.x0, y0: grid.y0 };
  }
  context.drawImage(treat.canvas, at.x + treat.x0, at.y + treat.y0);
}

/** Where a desk's cake stands, and how deep: in place of the thing on its top, the rest is taken. */
export function deskTreat(desk: Desk): { readonly at: Point; readonly depth: number } {
  const [u, v] =
    desk.kind === "back" ? [desk.u + 30, desk.v + 11] : [desk.u + 8, desk.v + desk.length - 6];
  const depth =
    desk.kind === "back" ? cozyDepth(u, v) : cozyDepth(desk.u + 7, desk.v + desk.length / 2) + 1;
  return { at: iso(u, v, 16), depth };
}
