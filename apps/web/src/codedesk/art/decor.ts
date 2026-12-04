// Derived from OpenSpace src/room/cozy/decor.ts (MIT, see ../NOTICE): what the rooms are made of,
// drawn once per room and per light. Everything behind the people goes on one canvas; what can
// stand in front of someone (a chair's back, a side desk, a couch's arm) is a piece of its own,
// drawn in depth order with the people.
import {
  ORIGIN,
  ROOM_BOX,
  ROOM_UNITS,
  WALL_HEIGHT,
  WALL_THICKNESS,
  iso,
  onCouchAt,
  type Area,
  type Couch,
  type Desk,
} from "../model/geometry.ts";
import type { DoorSpot } from "../model/layouts.ts";
import type { AmbianceMotion } from "./ambiances/index.ts";
import { paintSkyLife, type SkyLives, type WallRect } from "./ambiances/motion.ts";
import { SKY_GLOW, lamp, lightingOf, type CozyTime, type Rgb } from "./light.ts";
import { OFFICE_PALETTE as C } from "./palettes/office.ts";
import {
  box,
  canvasTarget,
  fillTop,
  fillWall,
  onLeftFace,
  onRightFace,
  outlined,
  outlinedBox,
  patchOnLeftFace,
  roomGrid,
  shadeFloor,
  spriteOf,
  tint,
  trimmed,
  wallEllipse,
  wallPatch,
  wallPixel,
  type Painter,
  type PixelGrid,
  type PixelTarget,
  type Sprite,
  type Tones,
  type Wall,
} from "./pixels.ts";
import type { WallClock } from "./clock.ts";

const OUTLINE = C.outline;
export const ob = (
  grid: PixelGrid,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z: number,
  height: number,
  tones: Tones,
  edge?: string,
) => outlinedBox(grid, u0, u1, v0, v1, z, height, tones, OUTLINE, edge);
export const art = (grid: PixelGrid, draw: (layer: PixelGrid) => void, colour: string = OUTLINE) =>
  outlined(grid, draw, colour);

/** Draw order of what stands on a room's floor: the further back, the earlier. */
export const cozyDepth = (u: number, v: number) => u + v;

/* The room itself */

/** Planks `width` units wide running along u (along v if `alongV`), a joint every `length`. */
export interface Planks {
  readonly tones: readonly string[];
  readonly seam: string;
  readonly joint: string;
  readonly width: number;
  readonly length: number;
  readonly alongV?: boolean;
}

export function paintPlanks(
  grid: PixelGrid,
  { tones, seam, joint, width, length, alongV = false }: Planks,
) {
  fillTop(grid, 0, ROOM_UNITS, 0, ROOM_UNITS, 0, (u, v) => {
    const [across, along] = alongV ? [u, v] : [v, u];
    const plank = Math.floor(across / width);
    if (across % width === width - 1) return seam;
    if ((along + plank * 29) % length === 0) return joint;
    const colour = tones[(plank * 7 + (plank >> 1)) % tones.length] ?? seam;
    if ((along * 13 + plank * 31) % 41 === 0) return tint(colour, 0.94);
    if (across % width === 0 && (along + plank * 5) % 11 < 6) return tint(colour, 1.05);
    return colour;
  });
}

/** Where the top of the back walls is above the pixel column x: what hangs from the ceiling. */
export const ceilingAt = (x: number) =>
  iso(-WALL_THICKNESS, -WALL_THICKNESS, WALL_HEIGHT).y + Math.floor(Math.abs(x - ORIGIN.x) / 2);

export function shadeAlongWalls(grid: PixelGrid) {
  shadeFloor(grid, 0, 6, 0, ROOM_UNITS, 0.9);
  shadeFloor(grid, 0, ROOM_UNITS, 0, 6, 0.9);
  shadeFloor(grid, 0, 3, 0, ROOM_UNITS, 0.92);
  shadeFloor(grid, 0, ROOM_UNITS, 0, 3, 0.92);
}

export function paintFloor(grid: PixelGrid) {
  paintPlanks(grid, {
    tones: C.planks,
    seam: C.plankSeam,
    joint: C.plankJoint,
    width: 4,
    length: 52,
  });
  shadeAlongWalls(grid);
}

export interface WallTones {
  readonly left: string;
  readonly right: string;
  readonly capTop: string;
  readonly capLeft: string;
  readonly capRight: string;
}

export function paintWallBoxes(grid: PixelGrid, W: WallTones) {
  const T = WALL_THICKNESS;
  art(grid, (layer) => {
    box(layer, -T, ROOM_UNITS, -T, 0, 0, WALL_HEIGHT, [W.capTop, W.right, W.capRight]);
    box(layer, -T, 0, 0, ROOM_UNITS, 0, WALL_HEIGHT, [W.capTop, W.capLeft, W.left]);
  });
}

/** Panels moulded in a wainscot, `width` wide every `step` from `from` to `to`, `z0` to `z1` up. */
export interface Panels {
  readonly from: number;
  readonly to: number;
  readonly step: number;
  readonly width: number;
  readonly z0: number;
  readonly z1: number;
}

/** A wainscot's panels: their moulding in shade below and on their near side, lit above and beyond. */
export function paintPanels(
  grid: PixelGrid,
  wall: Wall,
  { from, to, step, width, z0, z1 }: Panels,
  [shade, light]: readonly [string, string],
) {
  for (let a = from; a < to; a += step) {
    wallPatch(grid, wall, a, a + width, z0, z0 + 1, shade);
    wallPatch(grid, wall, a, a + width, z1 - 1, z1, light);
    wallPatch(grid, wall, a, a + 1, z0 + 1, z1 - 1, shade);
    wallPatch(grid, wall, a + width - 1, a + width, z0 + 1, z1 - 1, light);
  }
}

export function paintWalls(grid: PixelGrid) {
  const W = C.wall;
  const P = C.wainscot;
  paintWallBoxes(grid, W);
  for (const [wall, wainscot, panel, light, top] of [
    ["left", P.left, P.panelLeft, P.lightLeft, W.topLeft],
    ["right", P.right, P.panelRight, P.lightRight, W.topRight],
  ] as const) {
    wallPatch(grid, wall, 0, ROOM_UNITS, 0, 30, wainscot);
    paintPanels(grid, wall, { from: 4, to: ROOM_UNITS - 6, step: 14, width: 10, z0: 6, z1: 26 }, [
      panel,
      light,
    ]);
    wallPatch(grid, wall, 0, ROOM_UNITS, 29, 33, P.rail);
    wallPatch(grid, wall, 0, ROOM_UNITS, 32, 33, P.railLight);
    wallPatch(grid, wall, 0, ROOM_UNITS, 0, 4, P.base);
    wallPatch(grid, wall, 0, ROOM_UNITS, 3, 4, P.baseLight);
    wallPatch(grid, wall, 0, ROOM_UNITS, WALL_HEIGHT - 4, WALL_HEIGHT - 3, top);
  }
}

/**
 * The window's panes on the left wall (36 to 76 along it, 46 to 84 up): the sky of the hour, its
 * sun and clouds by day, low and pink at dusk, the moon and stars at night.
 */
export function paintPanes(grid: PixelGrid, time: CozyTime) {
  const wall: Wall = "left";
  const K = C.sky;
  const S = C.window;
  const sky = K[time];
  fillWall(grid, wall, 36, 76, 46, 84, (_, z) => bandAt(sky, z, 84, 38));
  const panes = [36, 76, 46, 84] as const;
  if (time === "night") {
    wallEllipse(grid, wall, 64, 74, 5.5, 5.5, K.moon);
    wallEllipse(grid, wall, 66.4, 75.4, 4.4, 4.4, sky[1]);
    wallPixel(grid, wall, 61, 72, K.moonShade);
    wallPixel(grid, wall, 62, 70, K.moonShade);
    for (const [a, z] of [
      [40, 80],
      [47, 72],
      [52, 81],
      [70, 62],
      [44, 60],
      [72, 79],
      [50, 50],
      [68, 52],
    ] as const) {
      wallPixel(grid, wall, a, z, K.star);
    }
    return;
  }
  const dusk = time === "dusk";
  if (dusk) {
    wallEllipse(grid, wall, 66, 52, 6, 6, K.sunLow, panes);
    wallEllipse(grid, wall, 66.6, 52.6, 4, 4, K.sunLowLight, panes);
  } else {
    wallEllipse(grid, wall, 66, 74, 5.5, 5.5, K.sun);
    wallEllipse(grid, wall, 66.6, 74.6, 4, 4, K.sunLight);
    wallPixel(grid, wall, 67, 76, S.sunGlint);
  }
  const tones = dusk
    ? ([K.duskCloud, K.duskCloudShade] as const)
    : ([S.cloud, S.cloudShade] as const);
  paintCloud(grid, wall, 46, 64, 1, OFFICE_CLOUD, tones);
  paintCloud(grid, wall, 62, 58, 0.7, OFFICE_CLOUD, tones);
}

/** The office window's panes (paintPanes): its view's glass. */
export const OFFICE_GLASS: WallRect = { wall: "left", a0: 36, a1: 76, z0: 46, z1: 84 };

/**
 * What passes in the offices' sky (C.sky): its lightest bands as clouds, a bird as dark as the
 * night by day, its stars at night.
 */
export const OFFICE_SKY_LIFE: SkyLives = {
  day: { over: C.sky.day, cloud: [C.sky.day[5], C.sky.day[4]], bird: C.sky.night[0] },
  dusk: { over: C.sky.dusk, cloud: [C.sky.dusk[5], C.sky.dusk[4]] },
  night: { over: C.sky.night, star: C.sky.star },
};

/** The offices' window coming to life: its sky as OFFICE_SKY_LIFE has it, in OFFICE_GLASS. */
export const OFFICE_WINDOW: AmbianceMotion<"view"> = {
  masks: {},
  paint: ({ view }, frame, { time }) =>
    paintSkyLife(view, OFFICE_GLASS, OFFICE_SKY_LIFE[time], frame, 1),
};

/** Which of `colours` (top first) shows at `z`: `span` units cut into as many bands from `top` down. */
export const bandAt = <T>(colours: readonly T[], z: number, top: number, span: number) =>
  colours[
    Math.min(colours.length - 1, Math.max(0, Math.floor((top - z) / (span / colours.length))))
  ];

/** A cloud's body, `rx` by `ry`, and its puff on top: `da`, `dz` from the body, `ra` by `rz`. */
export interface CloudShape {
  readonly rx: number;
  readonly ry: number;
  readonly puff: readonly [da: number, dz: number, ra: number, rz: number];
}

const OFFICE_CLOUD: CloudShape = { rx: 6, ry: 2.6, puff: [2, 2, 3.4, 2.6] };

/** A cloud on a back wall at (`ca`, `cz`), `size` times its shape, its shade under it, cut to `within`. */
export function paintCloud(
  target: PixelTarget,
  wall: Wall,
  ca: number,
  cz: number,
  size: number,
  { rx, ry, puff: [da, dz, ra, rz] }: CloudShape,
  [light, shade]: readonly [string, string],
  within?: readonly [number, number, number, number],
) {
  wallEllipse(target, wall, ca, cz - 1, rx * size, ry * size, shade, within);
  wallEllipse(target, wall, ca, cz, rx * size, ry * size, light, within);
  wallEllipse(target, wall, ca + da * size, cz + dz * size, ra * size, rz * size, light, within);
}

export function paintWindow(grid: PixelGrid, time: CozyTime) {
  const wall: Wall = "left";
  const S = C.window;
  const F = C.sunflower;
  wallPatch(grid, wall, 32, 80, 42, 88, S.frame);
  wallPatch(grid, wall, 33, 79, 43, 87, S.pane);
  paintPanes(grid, time);
  wallPatch(grid, wall, 55, 57, 46, 84, S.pane);
  wallPatch(grid, wall, 36, 76, 64, 66, S.pane);
  wallPatch(grid, wall, 36, 76, 46, 47, S.mullionShade);
  ob(grid, 0, 6, 30, 82, 40, 3, S.sill, S.sillEdge);
  art(grid, (layer) => {
    const { x, y } = iso(3, 70, 43);
    layer.rect(x - 3, y - 6, 7, 6, F.pot);
    layer.rect(x + 2, y - 6, 2, 6, F.potShade);
    layer.rect(x - 4, y - 7, 9, 2, F.potRim);
    layer.line(x, y - 8, x, y - 14, F.stem);
    layer.points(
      [
        [x - 1, y - 11],
        [x - 2, y - 11],
        [x + 1, y - 10],
      ],
      F.leaf,
    );
    layer.ellipse(x + 0.5, y - 17.5, 4, 4, F.petals);
    layer.ellipse(x + 0.5, y - 17.5, 1.8, 1.8, F.heart);
    layer.set(x - 2, y - 20, F.petalLight);
  });
  const curtain = C.curtain;
  for (const [a0, a1] of [
    [28, 38],
    [74, 84],
  ] as const) {
    for (let a = a0; a < a1; a++) {
      const tone = curtain[(a - a0) % 3 === 2 ? 2 : (a - a0) % 3 === 0 ? 0 : 1];
      const bottom = Math.round(44 + Math.abs(a - (a0 + a1) / 2) * 0.6);
      wallPatch(grid, wall, a, a + 1, bottom, 88, tone);
      wallPixel(grid, wall, a, bottom, curtain[2]);
    }
  }
  wallPatch(grid, wall, 28, 38, 60, 62, C.curtainTie);
  wallPatch(grid, wall, 74, 84, 60, 62, C.curtainTie);
  wallPatch(grid, wall, 26, 86, 86, 91, curtain[1]);
  wallPatch(grid, wall, 26, 86, 90, 91, curtain[0]);
  for (let a = 26; a < 86; a += 4) {
    wallPixel(grid, wall, a + 1, 85, curtain[1]);
    wallPixel(grid, wall, a + 2, 85, curtain[1]);
    wallPixel(grid, wall, a + 3, 86, curtain[2]);
    wallPixel(grid, wall, a, 86, curtain[2]);
  }
  wallPatch(grid, wall, 24, 88, 91, 92, C.curtainRod);
}

/** The door on the left wall, in its frame, two panels, its knob and a moon on a plaque. */
export function paintDoor(grid: PixelGrid, { a0, a1, height }: DoorSpot) {
  const D = C.door;
  const wall: Wall = "left";
  wallPatch(grid, wall, a0 - 2, a1 + 2, 0, height + 3, OUTLINE);
  wallPatch(grid, wall, a0 - 1, a1 + 1, 0, height + 2, D.frame);
  wallPatch(grid, wall, a0 - 1, a1 + 1, height + 1, height + 2, D.frameLight);
  wallPatch(grid, wall, a0, a1, 0, height, D.leaf);
  wallPatch(grid, wall, a0, a0 + 1, 0, height, D.leafLight);
  wallPatch(grid, wall, a1 - 1, a1, 0, height, D.leafShade);
  for (const [z0, z1] of [
    [6, 26],
    [32, height - 6],
  ] as const) {
    wallPatch(grid, wall, a0 + 3, a1 - 3, z0, z1, D.panel);
    wallPatch(grid, wall, a0 + 3, a1 - 3, z1 - 1, z1, D.panelLight);
    wallPatch(grid, wall, a0 + 3, a0 + 4, z0, z1, D.panelLight);
  }
  wallPatch(grid, wall, a1 - 5, a1 - 3, 28, 30, D.knob);
  wallPixel(grid, wall, a1 - 4, 28, D.knobShade);
  const middle = (a0 + a1) >> 1;
  wallPatch(grid, wall, middle - 4, middle + 4, height - 20, height - 13, D.sign);
  wallEllipse(grid, wall, middle + 0.5, height - 16, 2.2, 2.2, D.signInk);
  wallEllipse(grid, wall, middle + 1.6, height - 15.4, 1.8, 1.8, D.sign);
}

/** The mat in front of a door: its border in the darkest of `mat`, `weave` inside it. */
export function paintDoormat(
  grid: PixelGrid,
  { a0, a1 }: DoorSpot,
  mat: Tones = C.door.mat,
  weave: (u: number, v: number) => string = (u, v) => ((u + v) % 4 === 0 ? mat[0] : mat[1]),
) {
  fillTop(grid, 1, 12, a0 + 1, a1 - 1, 0, (u, v) =>
    u === 1 || u === 11 || v === a0 + 1 || v === a1 - 2 ? mat[2] : weave(u, v),
  );
}

/** A part of the floor, from (u0, v0) to (u1, v1). */
export interface FloorRect {
  readonly u0: number;
  readonly u1: number;
  readonly v0: number;
  readonly v1: number;
}

/**
 * A rug flat on `rect`: its outer row in `edge`, `weave` inside it (told how many rows in), a
 * fringe of `fringe` at both ends.
 */
export function paintFringedRug(
  grid: PixelGrid,
  { u0, u1, v0, v1 }: FloorRect,
  edge: string,
  fringe: string,
  weave: (u: number, v: number, inset: number) => string,
) {
  fillTop(grid, u0, u1, v0, v1, 0, (u, v) => {
    const inset = Math.min(u - u0, u1 - 1 - u, v - v0, v1 - 1 - v);
    return inset < 1 ? edge : weave(u, v, inset);
  });
  fillTop(grid, u0 - 2, u0, v0, v1, 0, (_u, v) => (v % 2 ? fringe : null));
  fillTop(grid, u1, u1 + 2, v0, v1, 0, (_u, v) => (v % 2 ? fringe : null));
}

/** A plant in a macramé hanger from the top of a wall. */
export function paintHangingPlant(
  grid: PixelGrid,
  [hx, hy]: readonly [number, number],
  length: number,
  lean: number,
) {
  const M = C.macrame;
  const L = C.leaves;
  const x = hx + lean;
  const y = hy + length;
  art(
    grid,
    (layer) => {
      for (const dx of [-5, 0, 5]) layer.line(hx, hy, x + dx, y, M.cord);
      for (const dx of [-3, 3]) layer.line(x + dx * 2, y - 10, x, y - 5, M.knot);
      layer.ellipse(hx, hy + 1, 1.5, 1.5, M.hook);
    },
    M.outline,
  );
  art(grid, (layer) => {
    for (const [dx, count] of [
      [-6, 4],
      [-2, 6],
      [3, 5],
      [7, 3],
    ] as const) {
      for (let index = 0; index < count; index++) {
        const leafY = y + 3 + index * 3;
        const leafX = x + dx + (index % 2 ? 1 : -1);
        layer.ellipse(leafX, leafY, 2.1, 1.6, L[(index + dx) & 1 ? 1 : 2]);
        layer.set(leafX - 1, leafY - 1, L[0]);
      }
    }
    for (const [dx, dy] of [
      [-5, -3],
      [-1, -5],
      [4, -4],
      [7, -2],
    ] as const) {
      layer.ellipse(x + dx, y + dy, 2.6, 2, L[1]);
      layer.set(x + dx - 1, y + dy - 1, L[0]);
    }
    for (let row = 0; row < 6; row++) {
      const half = row < 3 ? 7 : 7 - (row - 2) * 2;
      for (let dx = -half; dx < half; dx++) {
        layer.set(
          x + dx,
          y - 2 + row,
          dx < -half + 2 ? M.pot[0] : dx >= half - 3 ? M.pot[2] : M.pot[1],
        );
      }
    }
    layer.rect(x - 7, y - 2, 14, 1, M.potRim);
    layer.rect(x - 3, y + 1, 6, 1, M.potBand);
    layer.set(x - 1, y + 1, M.pot[1]);
  });
}

/* The furniture */

/** Something small on a desk or on drawers, drawn on a layer of its own at (x, y) on screen. */
export type Topper = (layer: PixelGrid, x: number, y: number) => void;

/** How a room's desks look. */
export interface DeskStyle {
  readonly top: Tones;
  readonly topEdge: string;
  readonly leg: Tones;
  /** The drawers under a back desk and under a side desk; null: a table on four legs. */
  readonly drawers: readonly [Tones, Tones] | null;
  readonly monitor: Tones;
  readonly monitorEdge: string;
  readonly stand: Tones;
  readonly vents: string;
  readonly keyboard: Tones;
  readonly key: string;
  /** A seat's tones for each desk in turn. */
  readonly seats: readonly Tones[];
  readonly chairBase: Tones;
  readonly chairPole: Tones;
  readonly backThing: Topper;
  readonly sideThing: Topper;
}

const backDeskOrigin = (desk: Desk) => ({ u: desk.u - 36, v: desk.v - 38 });

export function paintBackDesk(grid: PixelGrid, desk: Desk, S: DeskStyle) {
  const { u, v } = backDeskOrigin(desk);
  ob(grid, u + 37, u + 40, v + 39, v + 42, 0, 13, S.leg);
  if (S.drawers) ob(grid, u + 58, u + 71, v + 39, v + 51, 0, 13, S.drawers[0]);
  else for (const lv of [v + 39, v + 48]) ob(grid, u + 68, u + 71, lv, lv + 3, 0, 13, S.leg);
  ob(grid, u + 37, u + 40, v + 48, v + 51, 0, 13, S.leg);
  paintDeskTop(grid, desk, S);
  if (S.drawers) {
    for (const z of [4, 8]) onLeftFace(grid, v + 51, u + 58, u + 71, z, S.drawers[0][2]);
    for (const z of [2, 6, 10]) onLeftFace(grid, v + 51, u + 63, u + 66, z, S.top[0]);
  }
  paintBackPc(grid, desk, S);
  const { x, y } = iso(u + 66, v + 49, 16);
  art(grid, (layer) => S.backThing(layer, x, y));
}

/** A desk's top, the length of the desk along its wall. */
function paintDeskTop(grid: PixelGrid, desk: Desk, S: DeskStyle) {
  const [u1, v1] =
    desk.kind === "back" ? [desk.u + 36, desk.v + 14] : [desk.u + 14, desk.v + desk.length];
  ob(grid, desk.u, u1, desk.v, v1, 13, 3, S.top, S.topEdge);
}

/** A back desk's computer: the monitor on its stand, its screen towards the room, the keyboard. */
function paintBackPc(grid: PixelGrid, desk: Desk, S: DeskStyle) {
  const { u, v } = backDeskOrigin(desk);
  ob(grid, u + 54, u + 60, v + 40, v + 44, 16, 3, S.stand);
  ob(grid, u + 44, u + 70, v + 40, v + 44, 19, 17, S.monitor, S.monitorEdge);
  patchOnLeftFace(grid, v + 44, u + 46, u + 68, 21, 35, C.screen);
  onLeftFace(grid, v + 44, u + 46, u + 68, 34, C.screenTop);
  ob(grid, u + 46, u + 60, v + 46, v + 50, 16, 1, S.keyboard);
  for (let key = u + 47; key < u + 59; key += 2) {
    for (const row of [v + 47, v + 49]) {
      const at = iso(key, row, 17);
      grid.set(at.x, at.y - 1, S.key);
    }
  }
}

export const mug: Topper = (layer, x, y) => {
  const M = C.mug;
  layer.rect(x - 2, y - 6, 5, 6, M.body);
  layer.rect(x + 2, y - 6, 1, 6, M.shade);
  layer.rect(x - 2, y - 7, 5, 1, M.rim);
  layer.points(
    [
      [x + 3, y - 4],
      [x + 4, y - 4],
      [x + 4, y - 3],
    ],
    M.body,
  );
  layer.points(
    [
      [x - 1, y - 6],
      [x, y - 6],
    ],
    M.coffee,
  );
};

export const succulent: Topper = (layer, x, y) => {
  const L = C.leaves;
  layer.rect(x - 3, y - 5, 7, 5, C.succulentPot[0]);
  layer.rect(x + 2, y - 5, 2, 5, C.succulentPot[1]);
  layer.ellipse(x - 1, y - 8, 2.4, 2.4, L[1]);
  layer.ellipse(x + 2, y - 9, 2.2, 2.4, L[2]);
  layer.ellipse(x, y - 11, 2, 2, L[0]);
};

/** [indent, length, colour of C.code] */
export const CODE_LINES: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>> = [
  [
    [0, 6, 0],
    [7, 8, 1],
  ],
  [
    [2, 5, 2],
    [8, 6, 3],
  ],
  [[2, 10, 4]],
  [
    [4, 4, 5],
    [9, 7, 3],
  ],
  [[4, 9, 1]],
  [
    [2, 3, 0],
    [6, 5, 2],
  ],
];

/** The screen of a back desk whose person works: still lines of code. */
export function paintCode(context: CanvasRenderingContext2D, desk: Desk) {
  const target = canvasTarget(context);
  const { u, v } = backDeskOrigin(desk);
  CODE_LINES.forEach((line, row) => {
    for (const [indent, length, colour] of line) {
      onLeftFace(
        target,
        v + 44,
        u + 48 + indent,
        u + 48 + indent + length,
        32 - row * 2,
        C.code[colour] ?? C.cursor,
      );
    }
  });
}

const STEAM = ["rgba(255, 255, 255, 0.75)", "rgba(255, 255, 255, 0.4)"] as const;
const STEAM_STEP_MS = 90;

/**
 * The steam of a hot drink rising from (x, y): three puffs rising and thinning at `frame`. It is
 * see-through (`tones`: thick, then thin), so it shows the same at every hour.
 */
export function steam(
  target: PixelTarget,
  x: number,
  y: number,
  frame: number,
  tones: readonly [string, string] = STEAM,
) {
  for (let index = 0; index < 3; index++) {
    const age = (frame + index * 7) % 21;
    if (age > 17) continue;
    target.set(
      x + (index - 1) * 2 + Math.round(Math.sin((age + index * 3) * 0.55)),
      y - Math.floor(age * 0.6),
      tones[age < 9 ? 0 : 1],
    );
  }
}

/** Steam curling up from the mug a back desk holds (its style's `backThing`), `time` (ms) its rhythm. */
export function paintSteam(context: CanvasRenderingContext2D, desk: Desk, time: number) {
  const { u, v } = backDeskOrigin(desk);
  const { x, y } = iso(u + 66, v + 49, 24);
  steam(canvasTarget(context), x, y, Math.floor(time / STEAM_STEP_MS));
}

/** The screen of a back desk with someone there who is not at work: lit, still. */
export function paintIdleScreen(context: CanvasRenderingContext2D, desk: Desk) {
  const target = canvasTarget(context);
  const { u, v } = backDeskOrigin(desk);
  for (let z = 22; z < 34; z++) onLeftFace(target, v + 44, u + 47, u + 67, z, C.screenGlow);
}

/** A desk along the right of the room, its person facing the left wall. */
export function paintSideDesk(grid: PixelGrid, desk: Desk, S: DeskStyle) {
  const { u, v } = desk;
  const end = v + desk.length;
  if (S.drawers) ob(grid, u + 1, u + 13, end - 13, end - 1, 0, 13, S.drawers[1]);
  else for (const lu of [u + 1, u + 10]) ob(grid, lu, lu + 3, end - 4, end - 1, 0, 13, S.leg);
  ob(grid, u + 1, u + 4, v + 1, v + 4, 0, 13, S.leg);
  ob(grid, u + 10, u + 13, v + 1, v + 4, 0, 13, S.leg);
  if (S.drawers) {
    for (const z of [4, 8]) onLeftFace(grid, end - 1, u + 1, u + 13, z, S.drawers[1][2]);
    for (const z of [2, 6, 10]) onLeftFace(grid, end - 1, u + 6, u + 9, z, S.drawers[1][0]);
  }
  paintDeskTop(grid, desk, S);
  paintSidePc(grid, desk, S);
  const { x, y } = iso(u + 8, end - 6, 16);
  art(grid, (layer) => S.sideThing(layer, x, y));
}

/** The power light of a side desk's monitor, its screen turned away from the room. */
const sideLed = (target: PixelTarget, { u, v }: Desk, colour: string) =>
  onLeftFace(target, v + 20, u + 4, u + 8, 21, colour);

/** A side desk's computer: the monitor on its stand, its back and power light to the room, the keyboard. */
function paintSidePc(grid: PixelGrid, desk: Desk, S: DeskStyle) {
  const { u, v } = desk;
  ob(grid, u + 5, u + 9, v + 7, v + 13, 16, 3, S.stand);
  ob(grid, u + 4, u + 8, v + 1, v + 20, 19, 16, S.monitor, S.monitorEdge);
  for (const z of [24, 27, 30]) onRightFace(grid, u + 8, v + 5, v + 16, z, S.vents);
  sideLed(grid, desk, C.led);
  ob(grid, u - 6, u - 1, v + 19, v + 30, 16, 1, S.keyboard);
}

/* A sleeper's computer on standby */

/** How far along and up a back desk's screen its standby dot is, in steps of DOT_STEP_MS. */
const DOT_SPAN = { along: 16, up: 8 } as const;
const DOT_STEP_MS = { along: 160, up: 230 } as const;

const bounce = (step: number, span: number) => span - Math.abs((step % (2 * span)) - span);

/** Where a standby screen's dot is `time` (ms) into its bounce, from the screen's bottom left. */
export function standbyDotAt(time: number, reducedMotion: boolean) {
  if (reducedMotion) return { along: DOT_SPAN.along / 2, up: DOT_SPAN.up / 2 };
  return {
    along: bounce(Math.floor(time / DOT_STEP_MS.along), DOT_SPAN.along),
    up: bounce(Math.floor(time / DOT_STEP_MS.up), DOT_SPAN.up),
  };
}

/**
 * The computer of a desk whose person sleeps: a back desk's screen left dark, a dot bouncing
 * round it; a side desk's power light on standby.
 */
export function paintStandby(
  context: CanvasRenderingContext2D,
  desk: Desk,
  time: number,
  reducedMotion: boolean,
) {
  const target = canvasTarget(context);
  if (desk.kind === "side") {
    sideLed(target, desk, C.ledStandby);
    return;
  }
  const { u, v } = backDeskOrigin(desk);
  const dot = standbyDotAt(time, reducedMotion);
  for (const z of [23, 24]) {
    const a = u + 48 + dot.along;
    onLeftFace(target, v + 44, a, a + 2, z + dot.up, C.led);
  }
}

/* The outline of what is under the pointer, and the pixels a click falls on */

const outlines = new WeakMap<object, Sprite>();

/** A light line round what `paint` draws, made once per `key` (what it draws). */
export function paintOutline(context: CanvasRenderingContext2D, key: object, paint: Painter) {
  let found = outlines.get(key);
  if (!found) {
    const grid = roomGrid();
    paint(grid);
    // The hover's white would vanish on a white desk top: the lit "+"'s yellow shows on all.
    found = spriteOf(grid.ring(C.plateHover));
    outlines.set(key, found);
  }
  context.drawImage(found.canvas, found.x, found.y);
}

const shapes = new WeakMap<object, PixelGrid>();

/** What `paint` draws, on a grid just big enough for it, made once per `key`. */
export function shapeOf(key: object, paint: Painter): PixelGrid {
  let shape = shapes.get(key);
  if (!shape) {
    const grid = roomGrid();
    paint(grid);
    shape = trimmed(grid);
    shapes.set(key, shape);
  }
  return shape;
}

const paintPc = (grid: PixelGrid, desk: Desk, S: DeskStyle) =>
  (desk.kind === "back" ? paintBackPc : paintSidePc)(grid, desk, S);

/** A light line round a desk's computer; its shape is the same in every style, so kept per desk. */
export const paintPcOutline = (context: CanvasRenderingContext2D, desk: Desk, S: DeskStyle) =>
  paintOutline(context, desk, (grid) => paintPc(grid, desk, S));

/** Whether a room pixel is on a desk as drawn, its top or its computer: the same in every style. */
export const onDeskShape = (desk: Desk, S: DeskStyle, x: number, y: number) =>
  shapeOf(desk, (grid) => {
    paintDeskTop(grid, desk, S);
    paintPc(grid, desk, S);
  }).get(x, y) !== null;

/** An office chair's seat on its pole and its star base, (u, v) its middle. */
export function paintChairSeat(
  grid: PixelGrid,
  u: number,
  v: number,
  seat: Tones,
  base: Tones,
  pole: Tones,
) {
  ob(grid, u - 6, u + 6, v - 2, v + 2, 0, 2, base);
  ob(grid, u - 2, u + 2, v - 6, v + 6, 0, 2, base);
  ob(grid, u - 1, u + 1, v - 1, v + 1, 2, 7, pole);
  ob(grid, u - 6, u + 6, v - 6, v + 6, 9, 2, seat, tint(seat[0], 1.06));
}

export function paintChairBack(
  grid: PixelGrid,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  seat: Tones,
  z: number,
  height: number,
  pole: Tones,
) {
  const cu = (u0 + u1) >> 1;
  const cv = (v0 + v1) >> 1;
  ob(grid, cu - 1, cu + 1, cv - 1, cv + 1, 10, Math.max(1, z - 10), pole);
  ob(grid, u0, u1, v0, v1, z, height, seat, tint(seat[0], 1.06));
}

/** A drawer unit against a wall, its drawers on `face`, something on top. */
export interface Drawers {
  readonly u0: number;
  readonly u1: number;
  readonly v0: number;
  readonly v1: number;
  readonly height: number;
  readonly tones: Tones;
  readonly face: Wall;
  readonly topper?: Topper;
}

export function paintDrawers(
  grid: PixelGrid,
  { u0, u1, v0, v1, height, tones, face, topper }: Drawers,
) {
  ob(grid, u0, u1, v0, v1, 0, height, tones, tint(tones[0], 1.05));
  const step = Math.floor(height / 3);
  const line = tint(tones[2], 0.88);
  const light = tint(tones[0], 1.03);
  const along = (z: number, a: number, b: number, colour: string) =>
    face === "left"
      ? onLeftFace(grid, v1, a, b, z, colour)
      : onRightFace(grid, u1, a, b, z, colour);
  const [a0, a1] = face === "left" ? [u0, u1] : [v0, v1];
  const middle = (a0 + a1) >> 1;
  for (let index = 1; index < 3; index++) along(index * step + 1, a0, a1, line);
  for (let index = 0; index < 3; index++) {
    const z = index * step + (step >> 1) + 1;
    along(z, middle - 2, middle + 2, light);
    along(z - 1, middle - 2, middle + 2, line);
  }
  const top = iso(((u0 + u1) >> 1) + 3, ((v0 + v1) >> 1) + 3, height);
  if (topper) art(grid, (layer) => topper(layer, top.x, top.y));
}

export interface CouchTones {
  readonly body: Tones;
  readonly edge: string;
  readonly cushion: Tones;
  readonly cushionEdge: string;
}

function couchBox(
  grid: PixelGrid,
  couch: Couch,
  across: readonly [number, number],
  along: readonly [number, number],
  z: number,
  height: number,
  tones: Tones,
  edge?: string,
) {
  const [u0, v0] = onCouchAt(couch, across[0], along[0]);
  const [u1, v1] = onCouchAt(couch, across[1], along[1]);
  ob(grid, u0, u1, v0, v1, z, height, tones, edge);
}

/** A couch against a wall but its front arm: `seats` cushions, and a star pillow (null: none). */
export function paintCouch(
  grid: PixelGrid,
  couch: Couch,
  tones: CouchTones = C.couch,
  seats = 2,
  pillow: number | null = 16,
) {
  const K = C.couch;
  const { depth, length } = couch;
  const slot = Math.floor((length - 12) / seats);
  couchBox(grid, couch, [0, 7], [0, length], 0, 26, tones.body, tones.edge);
  couchBox(grid, couch, [4, depth], [0, 7], 0, 16, tones.body, tones.edge);
  couchBox(grid, couch, [6, depth], [6, length - 6], 0, 9, tones.body);
  for (let seat = 0; seat < seats; seat++) {
    couchBox(
      grid,
      couch,
      [7, depth],
      [7 + seat * slot, 6 + (seat + 1) * slot],
      9,
      4,
      tones.cushion,
      tones.cushionEdge,
    );
  }
  if (pillow === null) return;
  art(grid, (layer) => {
    const { x, y } = iso(...onCouchAt(couch, 10, pillow), 13);
    layer.pattern(
      x - 6,
      y - 10,
      [
        "......y......",
        ".....yyy.....",
        "....yyyyy....",
        "yyyyyyyyyyyyy",
        ".yyyyyyyyyyy.",
        "..yyyyyyyyy..",
        "...yyyyyyy...",
        "..yyyyyyyyy..",
        "..yyyy.yyyy..",
        ".yyy.....yyy.",
        ".yy.......yy.",
      ],
      { y: K.star },
    );
    for (let index = 0; index < 4; index++)
      layer.set(x - 3 + index, y - 7 + (index >> 1), K.starLight);
    layer.points(
      [
        [x + 2, y - 4],
        [x + 3, y - 4],
        [x + 4, y - 5],
        [x + 4, y - 3],
        [x + 3, y - 3],
      ],
      K.starShade,
    );
    layer.points(
      [
        [x - 2, y - 5],
        [x + 2, y - 5],
      ],
      OUTLINE,
    );
    layer.points(
      [
        [x - 1, y - 3],
        [x, y - 3],
        [x + 1, y - 3],
      ],
      OUTLINE,
    );
  });
}

export function paintCouchArm(grid: PixelGrid, couch: Couch, tones: CouchTones = C.couch) {
  couchBox(
    grid,
    couch,
    [4, couch.depth],
    [couch.length - 7, couch.length],
    0,
    16,
    tones.body,
    tones.edge,
  );
}

/** The draw order of the back of a chair at a desk, in front of whoever sits there facing it. */
export const chairBackDepth = (seat: { readonly u: number; readonly v: number }) =>
  cozyDepth(seat.u, seat.v + 6);

/** The draw order of a couch's front arm, in front of whoever sits at that end. */
export const couchArmDepth = (couch: Couch) => cozyDepth(...onCouchAt(couch, 11, couch.length - 3));

export interface MonsteraPot {
  readonly light: string;
  readonly base: string;
  readonly shade: string;
  readonly rim: string;
  readonly face: boolean;
}

export const OFFICE_POT: MonsteraPot = {
  light: C.monstera.potLight,
  base: C.monstera.pot,
  shade: C.monstera.potShade,
  rim: C.monstera.potRim,
  face: true,
};

const MONSTERA_LEAVES = [
  [-1, -68, 9, 6],
  [13, -62, 10, 6.5],
  [-15, -58, 10, 6.5],
  [4, -50, 10, 6.5],
  [-19, -40, 10, 6.5],
  [18, -42, 10, 6.5],
  [-9, -31, 8, 5.5],
  [10, -30, 8, 5.5],
] as const;

export function paintMonstera(
  grid: PixelGrid,
  u: number,
  v: number,
  pot: MonsteraPot = OFFICE_POT,
) {
  const M = C.monstera;
  const { x, y } = iso(u, v);
  const leaf = (cx: number, cy: number, rx: number, ry: number, angle: number, light: boolean) =>
    art(grid, (layer) => {
      const tones = light ? M.leavesLight : M.leaves;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const at = (a: number, b: number): [number, number] => [
        Math.floor(cx + a * cos - b * sin),
        Math.floor(cy + a * sin + b * cos),
      ];
      layer.turnedEllipse(cx, cy, rx, ry, angle, tones[2]);
      layer.turnedEllipse(cx - 0.6, cy - 0.8, rx - 1, ry - 1, angle, tones[1], [tones[2]]);
      layer.turnedEllipse(
        cx - 0.6 + cos * rx * 0.2,
        cy - 0.8 + sin * rx * 0.2 - ry * 0.35,
        rx * 0.45,
        ry * 0.25,
        angle,
        tones[0],
        [tones[1]],
      );
      for (let a = -rx + 1; a < rx - 1; a++) layer.set(...at(a, 0), tones[2]);
      for (const f of [-0.5, -0.05, 0.4]) {
        for (const side of [-1, 1]) {
          for (let index = 0; index < ry * 0.6; index++) {
            layer.set(...at(f * rx + index * 0.5, side * (ry - 0.5 - index)), null);
          }
        }
      }
      layer.set(...at(-rx + 0.5, 0), null);
      layer.set(...at(-rx + 1.5, 0), null);
    });
  for (const [dx, dy] of MONSTERA_LEAVES) {
    grid.line(x, y - 20, x + dx, y + dy, M.stem);
    grid.line(x, y - 20, x + dx + 1, y + dy, M.stem);
  }
  MONSTERA_LEAVES.forEach(([dx, dy, rx, ry], index) =>
    leaf(x + dx, y + dy, rx, ry, Math.atan2((dy + 22) * 0.35, dx || 0.1), index % 2 === 1),
  );
  art(grid, (layer) => {
    for (let row = 0; row < 20; row++) {
      const half = row < 3 ? 12 : 11 - Math.floor((row - 3) / 6);
      for (let dx = -half; dx < half; dx++) {
        layer.set(
          x + dx,
          y - 20 + row,
          dx < -half + 3 ? pot.light : dx >= half - 5 ? pot.shade : pot.base,
        );
      }
    }
    layer.rect(x - 12, y - 20, 24, 1, pot.light);
    layer.rect(x - 11, y - 19, 22, 1, M.soil);
    layer.rect(x - 12, y - 18, 24, 1, pot.rim);
    if (!pot.face) return;
    layer.points(
      [
        [x - 5, y - 11],
        [x - 5, y - 10],
        [x + 3, y - 11],
        [x + 3, y - 10],
      ],
      OUTLINE,
    );
    layer.set(x - 5, y - 11, M.eye);
    layer.points(
      [
        [x - 3, y - 7],
        [x - 2, y - 6],
        [x - 1, y - 6],
        [x, y - 6],
        [x + 1, y - 7],
      ],
      OUTLINE,
    );
    layer.points(
      [
        [x - 9, y - 8],
        [x - 8, y - 8],
        [x + 5, y - 8],
        [x + 6, y - 8],
      ],
      C.blush,
    );
  });
}

export function paintLamp(grid: PixelGrid, at: { readonly u: number; readonly v: number }) {
  const L = C.lamp;
  const { x, y } = iso(at.u, at.v);
  art(grid, (layer) => {
    layer.ellipse(x, y - 1, 5, 2, L.base);
    layer.ellipse(x, y - 2, 4, 1.4, L.baseLight);
    layer.rect(x, y - 38, 1, 37, L.pole);
  });
  art(grid, (layer) => {
    for (let row = 0; row < 11; row++) {
      const half = 4 + Math.floor(row / 2);
      for (let dx = -half; dx <= half; dx++) {
        layer.set(
          x + dx,
          y - 49 + row,
          dx < -half + 2 ? L.shadeLight : dx > half - 3 ? L.shadeDark : L.shade,
        );
      }
    }
    layer.rect(x - 9, y - 39, 19, 1, L.shadeRim);
  });
}

/* A room, put together */

/** Something standing on the floor of the back layer: painted from back to front. */
export interface Standing {
  readonly depth: number;
  readonly paint: (grid: PixelGrid) => void;
  /** Where it stands: whoever walks behind it is drawn behind it (hiding.ts). */
  readonly area?: Area;
}

export const standing = (
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  paint: (grid: PixelGrid) => void,
): Standing => ({
  depth: cozyDepth((u0 + u1) / 2, (v0 + v1) / 2),
  paint,
  area: { u0, u1, v0, v1 },
});

/** Something standing on all of `areas` (an L-shaped couch, a bed and its headboard). */
export const standingOn = (paint: (grid: PixelGrid) => void, ...areas: readonly Area[]): Standing =>
  standing(
    Math.min(...areas.map(({ u0 }) => u0)),
    Math.max(...areas.map(({ u1 }) => u1)),
    Math.min(...areas.map(({ v0 }) => v0)),
    Math.max(...areas.map(({ v1 }) => v1)),
    paint,
  );

/** A piece on a layer of its own, and over it what stands in front of it in the back layer. */
export function pieceGrid(
  depth: number,
  paint: (grid: PixelGrid) => void,
  floor: readonly Standing[],
): PixelGrid {
  const grid = roomGrid();
  const front = roomGrid();
  paint(grid);
  for (const thing of floor) if (thing.depth > depth) thing.paint(front);
  grid.cells.forEach((colour, index) => {
    const over = front.cells[index];
    if (colour && over) grid.cells[index] = over;
  });
  return grid;
}

export type RoomLight = ((colour: string, x: number, y: number) => string) | null;

export function toCanvas(grid: PixelGrid, light: RoomLight): HTMLCanvasElement {
  if (light) grid.recolour(light);
  const canvas = document.createElement("canvas");
  canvas.width = ROOM_BOX.width;
  canvas.height = ROOM_BOX.height;
  const context = canvas.getContext("2d");
  if (context) grid.paint(context);
  return canvas;
}

/** The clock of the offices and of the lounge, on the right wall above the coffee counter. */
export const ROOM_CLOCK: WallClock = { wall: "right", a: 52, z: 70, radius: 6 };

/** What screens shine in: never darkened while a room's lights are on. */
export const SCREEN_GLOW: readonly string[] = [C.screen, C.screenTop, C.screenGlow, C.led];

/**
 * A room's own light, beside the offices': its ambient light, lights on and off, at each mood
 * (multiplied), its floor lamp's at dusk and at night (added), the colours its lit lamp shines in.
 */
export interface OwnLight {
  readonly ambient?: {
    readonly on: Readonly<Record<CozyTime, Rgb>>;
    readonly off: Readonly<Record<CozyTime, Rgb>>;
  };
  readonly lampColour?: Readonly<Record<"dusk" | "night", Rgb>>;
  readonly lampGlow?: readonly string[];
}

/**
 * A room's light at a mood, its lights on (someone is there) or off: at dusk and at night its
 * floor lamp at `lampAt` lit and, at night, the `screens`' glow; `shining` left as is while lit.
 */
export function roomLight(
  lit: boolean,
  time: CozyTime,
  lampAt: { readonly u: number; readonly v: number },
  screens: ReadonlyArray<{ readonly u: number; readonly v: number }>,
  shining: readonly string[],
  own: OwnLight = {},
): RoomLight {
  const L = C.light;
  const ambient: Rgb = (own.ambient ?? L)[lit ? "on" : "off"][time];
  if (lit && time === "day" && ambient.every((channel) => channel === 1)) return null;
  const lampsOn = lit && time !== "day";
  const lampColour = own.lampColour ?? L.lamp;
  const lamps = lampsOn
    ? [
        lamp(lampAt.u, lampAt.v, 44, lampColour[time === "night" ? "night" : "dusk"], 74, 0.6, 4),
        ...(time === "night"
          ? screens.map((screen) => lamp(screen.u, screen.v, 26, L.screen, 32))
          : []),
      ]
    : [];
  const glow = [
    ...SKY_GLOW,
    ...(lit ? shining : []),
    ...(lampsOn ? (own.lampGlow ?? [C.lamp.shade, C.lamp.shadeLight, C.lamp.shadeDark]) : []),
  ];
  return lightingOf({ ambient, lamps }, new Set(glow));
}
