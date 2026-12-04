// Derived from OpenSpace src/room/cozy/clock.ts (MIT, see ../NOTICE): the clock on a wall of every
// room. Its face is part of the room's cached art; its hands are a layer of their own, drawn again
// only when the minute changes.
import { ROOM_BOX } from "../model/geometry.ts";
import { paintOutline, shapeOf } from "./decor.ts";
import { OFFICE_PALETTE as C } from "./palettes/office.ts";
import {
  canvasTarget,
  wallEllipse,
  wallPixel,
  type Painter,
  type PixelGrid,
  type PixelTarget,
  type Wall,
} from "./pixels.ts";

export type ClockTones = Readonly<Record<"rim" | "rimShade" | "face" | "tick", string>>;

/**
 * A clock on a back wall: its middle (`a` along the wall, `z` up) and its radius; `tones` its rim,
 * face and marks if not the offices'; `shape` the room's own drawing of it, drawn instead of a face.
 */
export interface WallClock {
  readonly wall: Wall;
  readonly a: number;
  readonly z: number;
  readonly radius: number;
  readonly tones?: ClockTones;
  readonly shape?: Painter;
}

const rightward = (wall: Wall) => (wall === "right" ? 1 : -1);

export function paintClockFace(grid: PixelGrid, clock: WallClock) {
  if (clock.shape) {
    clock.shape(grid);
    return;
  }
  const { wall, a, z, radius } = clock;
  const K = clock.tones ?? C.wallClock;
  const side = rightward(wall);
  wallEllipse(grid, wall, a + 0.5, z + 0.5, radius + 1.4, radius + 1.4, K.rimShade);
  wallEllipse(grid, wall, a + 0.5, z + 1, radius + 1, radius + 1, K.rim);
  wallEllipse(grid, wall, a + 0.5, z + 0.5, radius, radius, K.face);
  const mark = radius - 1;
  for (const [da, dz] of [
    [0, mark],
    [mark * side, 0],
    [0, -mark],
    [-mark * side, 0],
  ] as const) {
    wallPixel(grid, wall, a + da, z + dz, K.tick);
  }
}

/** The clock as drawn on its wall: what a click on it falls on. */
export const clockShape = (clock: WallClock) =>
  shapeOf(clock, (grid) => paintClockFace(grid, clock));

/** Where a bubble's tail points, in the room: the middle of the top of the clock as drawn. */
export function clockBubbleAnchor(clock: WallClock) {
  const shape = clockShape(clock);
  return { x: shape.x0 + shape.width / 2, y: shape.y0 };
}

/** A light line round the clock under the pointer. */
export const paintClockOutline = (context: CanvasRenderingContext2D, clock: WallClock) =>
  paintOutline(context, clock, (grid) => paintClockFace(grid, clock));

function hand(
  target: PixelTarget,
  { wall, a, z }: WallClock,
  turns: number,
  length: number,
  colour: string,
) {
  const side = rightward(wall);
  const angle = turns * Math.PI * 2;
  for (let step = 0; step <= length * 2; step++) {
    const along = step / 2;
    wallPixel(
      target,
      wall,
      Math.floor(a + 0.5 + Math.sin(angle) * along * side),
      Math.floor(z + 0.5 + Math.cos(angle) * along),
      colour,
    );
  }
}

/** The hands at `minute` of the day (0 to 1439). */
function paintClockHands(target: PixelTarget, clock: WallClock, minute: number) {
  const K = C.wallClock;
  hand(target, clock, (minute % 720) / 720, Math.max(2, clock.radius * 0.5), K.hands);
  hand(target, clock, (minute % 60) / 60, Math.max(3, clock.radius * 0.8), K.minute);
  wallPixel(target, clock.wall, clock.a, clock.z, K.pin);
}

export const minuteOfDay = (now: number) => {
  const date = new Date(now);
  return date.getHours() * 60 + date.getMinutes();
};

const hands = new Map<WallClock, { minute: number; canvas: HTMLCanvasElement }>();

/** The hands of a clock at `minute`, on a layer the size of a room. */
export function clockHands(clock: WallClock, minute: number): HTMLCanvasElement {
  let layer = hands.get(clock);
  if (!layer) {
    const canvas = document.createElement("canvas");
    canvas.width = ROOM_BOX.width;
    canvas.height = ROOM_BOX.height;
    layer = { minute: -1, canvas };
    hands.set(clock, layer);
  }
  const context = layer.canvas.getContext("2d");
  if (layer.minute !== minute && context) {
    context.clearRect(0, 0, ROOM_BOX.width, ROOM_BOX.height);
    paintClockHands(canvasTarget(context), clock, minute);
    layer.minute = minute;
  }
  return layer.canvas;
}
