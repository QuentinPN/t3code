// What shows on a sleeper besides its pose: its snot bubble, the drool at the corner of its mouth
// (seen from the front only) and, deep asleep after hours, an eye mask or a nightcap. Each is a
// small cached sprite drawn on the head's own art grid, leant and sunk with it, mirrored with it.
import type { Look } from "@t3tools/contracts";

import type { Point } from "../model/geometry.ts";
import { hashOf } from "../model/hash.ts";
import type { Room } from "../model/office.ts";
import {
  nightwearOf,
  sleepsDeeply,
  type Drool,
  type SleepLife,
  type Tilt,
} from "../model/sleep.ts";
import { isAway, isWalking, type Actor } from "../scene/actors.ts";
import { paintSnot } from "./people.ts";
import { ANCHOR, BOX } from "./people-hd/kit.ts";
import { OUTLINE, WARDROBE_COLORS } from "./people-hd/palette.ts";
import { headOffsetOf, leanAt, type Pose } from "./people-hd/sprite.ts";
import { PixelGrid, gridCanvas, tint } from "./pixels.ts";

const MASK = { band: "#5b4a8a", light: "#7a69ad", dark: "#433569", strap: "#3a2d5c" } as const;
const CAP_COLOURS = ["#4f6fd0", "#d0504f", "#4f9e6a", "#9a5fc0"] as const;
const FUR = WARDROBE_COLORS.white;
const FUR_SHADE = WARDROBE_COLORS.whiteShade;
const DROOL = WARDROBE_COLORS.tear;
const DROOL_SHINE = WARDROBE_COLORS.lensShine;

/** The eye mask from the front: over both eyes, its strap back to the ear. Rows from MASK_ROW. */
const MASK_FRONT = [".....hhhhhhhhhh.", "sssssbbbbbbbbbbb", "sssssbbbbbbbbbbb", ".....dddddddddd."];
const MASK_ROW = 11;
const MASK_COLUMN = 4;

/** A floppy nightcap, its tip and pompom hanging to the back of the head; the brim on the last row. */
const CAP = [
  "..........ccc......",
  "........cccccc.....",
  "..ww..cccccccccc...",
  ".wwwwcccccccccccc..",
  "..ww.dddccccccccc..",
  "....fffffffffffffff",
  "....ggggggggggggggg",
];
/** How far under the top of the hair the brim's lowest row sits. */
const CAP_SINK = 4;

const DROOLS: Readonly<Record<Drool, readonly string[]>> = {
  1: ["r"],
  2: ["r", "r"],
  3: ["r", "r", "gr", "rr"],
  drip: ["r", ".", ".", ".", "gr", "rr"],
};
/** The row under the open mouth of a slumped sleeper, and its corners. */
const DROOL_ROW = 18;
const MOUTH_CORNERS = { left: 13, right: 14 } as const;
const MOUTH_ROW = 17;

/** A grid as wide as a person's sprite, so it mirrors with it; rows `top` to `top + height`. */
const headGrid = (top: number, height: number) => new PixelGrid(BOX.x0, top, BOX.width, height);

/** Draws `rows` from (column, row) of the art, each row leant over as the head is at `tilt`. */
function leant(
  grid: PixelGrid,
  rows: readonly string[],
  column: number,
  row: number,
  tilt: Tilt,
  colours: Readonly<Record<string, string>>,
) {
  rows.forEach((line, index) => {
    const lean = leanAt(tilt, row + index);
    for (let x = 0; x < line.length; x++) {
      const colour = colours[line[x] ?? "."];
      if (colour) grid.set(column + x + lean, row + index, colour);
    }
  });
}

function maskGrid(tilt: Tilt): PixelGrid {
  const grid = headGrid(MASK_ROW, MASK_FRONT.length);
  leant(grid, MASK_FRONT, MASK_COLUMN, MASK_ROW, tilt, {
    h: MASK.light,
    b: MASK.band,
    d: MASK.dark,
    s: MASK.strap,
  });
  return grid;
}

function capGrid(brim: number, tilt: Tilt, colour: string): PixelGrid {
  const top = brim - CAP.length + 1;
  const grid = headGrid(top - 1, CAP.length + 2);
  leant(grid, CAP, 0, top, tilt, {
    c: colour,
    d: tint(colour, 0.78),
    w: FUR,
    f: FUR,
    g: FUR_SHADE,
  });
  return grid.outline(OUTLINE);
}

function droolGrid(drool: Drool, tilt: Tilt): PixelGrid {
  const rows = DROOLS[drool];
  const grid = headGrid(DROOL_ROW, rows.length);
  const corner = tilt < 0 ? MOUTH_CORNERS.left : MOUTH_CORNERS.right;
  const column = corner + leanAt(tilt, MOUTH_ROW) - (tilt < 0 ? 1 : 0);
  rows.forEach((line, index) => {
    for (let x = 0; x < line.length; x++) {
      const cell = line[x];
      const colour = cell === "r" ? DROOL : cell === "g" ? DROOL_SHINE : null;
      if (colour) grid.set(column + x, DROOL_ROW + index, colour);
    }
  });
  return grid;
}

const sprites = new Map<string, { readonly canvas: HTMLCanvasElement; readonly top: number }>();

function sprite(key: string, make: () => PixelGrid, mirrored: boolean) {
  const id = `${key}|${mirrored}`;
  let found = sprites.get(id);
  if (!found) {
    const grid = make();
    found = { canvas: gridCanvas(grid, mirrored), top: grid.y0 };
    sprites.set(id, found);
  }
  return found;
}

/** Lays a head sprite over a seated person posed `pose`, its hips at `feet`. */
function drawOnHead(
  context: CanvasRenderingContext2D,
  found: { readonly canvas: HTMLCanvasElement; readonly top: number },
  pose: Pose,
  feet: Point,
) {
  context.drawImage(
    found.canvas,
    Math.round(feet.x) - (ANCHOR.x - BOX.x0),
    Math.round(feet.y) - ANCHOR.sit + found.top + headOffsetOf(pose).y,
  );
}

export interface Sleeper {
  readonly key: string;
  readonly look: Look;
  /** How far above its hips the top of its hair is, in room pixels (figureHeight). */
  readonly height: number;
}

/**
 * What a seated sleeper shows over its sprite: its snot bubble or its drool, and with `nightwear`
 * an eye mask or a nightcap (a mask under a hat). A mask only shows on a face seen from the front.
 */
export function paintSleeperExtras(
  context: CanvasRenderingContext2D,
  sleeper: Sleeper,
  life: SleepLife,
  pose: Pose,
  feet: Point,
  nightwear: boolean,
) {
  const back = pose.direction.startsWith("up");
  const mirrored = pose.direction.endsWith("left");
  const { tilt } = pose;
  if (life.snot) paintSnot(context, life.snot, pose, feet);
  if (life.drool && !back) {
    const drool = life.drool;
    drawOnHead(
      context,
      sprite(`drool|${drool}|${tilt}`, () => droolGrid(drool, tilt), mirrored),
      pose,
      feet,
    );
  }
  if (!nightwear) return;
  if (nightwearOf(sleeper.key) === "mask" || sleeper.look.hat !== "none") {
    if (back) return;
    drawOnHead(
      context,
      sprite(`mask|${tilt}`, () => maskGrid(tilt), mirrored),
      pose,
      feet,
    );
    return;
  }
  const brim = ANCHOR.sit - sleeper.height + CAP_SINK;
  const colour = CAP_COLOURS[hashOf(sleeper.key) % CAP_COLOURS.length] ?? CAP_COLOURS[0];
  drawOnHead(
    context,
    sprite(`cap|${brim}|${tilt}|${colour}`, () => capGrid(brim, tilt, colour), mirrored),
    pose,
    feet,
  );
}

/** The seats of a project room's deep sleepers, sat in their own chair: it tilts back. */
export function recliningSeats(
  room: Room,
  actors: ReadonlyMap<string, Actor>,
  time: number,
  reducedMotion: boolean,
): Set<number> | null {
  if (room.kind !== "project") return null;
  let seats: Set<number> | null = null;
  for (const { key, seat, state } of room.characters) {
    if (state !== "sleeping") continue;
    const actor = actors.get(key);
    if (actor && (isWalking(actor) || isAway(actor) || actor.via !== null)) continue;
    if (!sleepsDeeply(actor?.stateSince ?? Number.NEGATIVE_INFINITY, time, reducedMotion)) continue;
    seats ??= new Set();
    seats.add(seat);
  }
  return seats;
}
