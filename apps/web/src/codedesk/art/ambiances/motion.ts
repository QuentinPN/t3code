// Derived from OpenSpace src/room/cozy/motion.ts (MIT, see ../../NOTICE): what moves in an
// ambiance's decor, drawn each frame over the room's cached art on layers taking only the cells the
// art painted in some colours (a mask taken once, before its light): what stands in front keeps it
// out, and the room is never painted again.
import { ROOM_BOX } from "../../model/geometry.ts";
import type { CozyTime } from "../light.ts";
import { wallPatch, wallX, wallY, type PixelGrid, type PixelTarget, type Wall } from "../pixels.ts";

/** What a layer draws its pixels with: the room's canvas, or a test's. */
export interface Pen {
  fillStyle: CanvasRenderingContext2D["fillStyle"];
  fillRect(x: number, y: number, width: number, height: number): void;
}

/** For each cell of a room's box: 0 off the mask, else 1 + the place of the art's colour there. */
export type CellMask = Uint16Array;

export function colourMask(grid: PixelGrid, colours: readonly string[]): CellMask {
  const places = new Map<string, number>();
  colours.forEach((colour, index) => {
    if (!places.has(colour)) places.set(colour, index + 1);
  });
  const mask: CellMask = new Uint16Array(ROOM_BOX.width * ROOM_BOX.height);
  grid.cells.forEach((colour, cell) => {
    if (colour) mask[cell] = places.get(colour) ?? 0;
  });
  return mask;
}

/** A part of a back wall, `a0` to `a1` along it and `z0` to `z1` up: a window's glass. */
export interface WallRect {
  readonly wall: Wall;
  readonly a0: number;
  readonly a1: number;
  readonly z0: number;
  readonly z1: number;
}

/** `mask` kept only inside `rect` on its wall: what a window's view shows, and nowhere else. */
export function withinWall(mask: CellMask, rect: WallRect): CellMask {
  const inside = new Uint8Array(mask.length);
  const target: PixelTarget = {
    set(x, y) {
      if (x < 0 || y < 0 || x >= ROOM_BOX.width || y >= ROOM_BOX.height) return;
      inside[Math.floor(y) * ROOM_BOX.width + Math.floor(x)] = 1;
    },
  };
  wallPatch(target, rect.wall, rect.a0, rect.a1, rect.z0, rect.z1, "");
  return mask.map((tone, cell) => (inside[cell] ? tone : 0));
}

/** Single pixels drawn by `pen` over the cells of `mask` only: made once with the room's art. */
export class MotionLayer implements PixelTarget {
  pen: Pen | null = null;
  readonly mask: CellMask;
  /** The mask's colours, in its order. */
  readonly colours: readonly string[];
  constructor(mask: CellMask, colours: readonly string[]) {
    this.mask = mask;
    this.colours = colours;
  }

  private cell(x: number, y: number): number {
    const column = Math.floor(x);
    const row = Math.floor(y);
    return column < 0 || row < 0 || column >= ROOM_BOX.width || row >= ROOM_BOX.height
      ? -1
      : row * ROOM_BOX.width + column;
  }

  /**
   * Which of the mask's colours the art has at (x, y), by its place among them; -1 off the mask.
   */
  toneAt(x: number, y: number): number {
    const cell = this.cell(x, y);
    return cell < 0 ? -1 : (this.mask[cell] ?? 0) - 1;
  }

  /** The art's colour at (x, y) if it is one of the mask's; null off the mask. */
  colourAt(x: number, y: number): string | null {
    const tone = this.toneAt(x, y);
    return tone < 0 ? null : (this.colours[tone] ?? null);
  }

  set(x: number, y: number, colour: string) {
    const cell = this.cell(x, y);
    if (cell < 0 || !this.mask[cell] || !this.pen) return;
    this.pen.fillStyle = colour;
    this.pen.fillRect(Math.floor(x), Math.floor(y), 1, 1);
  }
}

/**
 * A point of a back wall drawn `now` where the art shows it `was`: left alone where something else
 * was drawn over it (a glint on the sea, a mullion), or where it does not change.
 */
export function redraw(
  layer: MotionLayer,
  wall: Wall,
  a: number,
  z: number,
  was: string,
  now: string,
) {
  if (was === now) return;
  const x = wallX(wall, a);
  const y = wallY(wall, a, z);
  if (layer.colourAt(x, y) === was) layer.set(x, y, now);
}

/**
 * A number in [0, 1) that stays the same for (a, b): where the stars fall, which way a flame leans.
 */
export function hash(a: number, b: number): number {
  let value = (a * 374761393 + b * 668265263) | 0;
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

/**
 * A flame flickering where the art has one: its cells in the box `width` by `height` standing on
 * (x, y) take its `tones` (edge, body, heart, core, as its mask lists them) by how hot they are
 * this frame, hotter low and in the middle, the middle swaying. Its outline stays the art's.
 */
export function flicker(
  layer: MotionLayer,
  x: number,
  y: number,
  width: number,
  height: number,
  tones: readonly [string, string, string, string],
  frame: number,
  seed: number,
) {
  const step = frame >> 1;
  const sway = (hash(seed, step) - 0.5) * 2.4;
  const breath = hash(step, seed + 7) * 0.2 - 0.1;
  const half = width / 2;
  for (let row = 0; row < height; row++) {
    const up = (row + 0.5) / height;
    const py = y - 1 - row;
    const middle = x + 0.5 + sway * up;
    for (let px = Math.floor(x - half) - 1; px <= Math.ceil(x + half) + 1; px++) {
      if (layer.toneAt(px, py) < 0) continue;
      const across = Math.abs(px + 0.5 - middle) / (half * (1.1 - up * 0.6) + 0.5);
      const heat =
        1.05 - across - up * 0.75 + breath + (hash(px * 31 + py, step + seed) - 0.5) * 0.18;
      layer.set(px, py, tones[heat > 0.62 ? 3 : heat > 0.38 ? 2 : heat > 0.12 ? 1 : 0]);
    }
  }
}

/**
 * A light glimmering where the art has it (a lantern's glass, a bulb): each of its cells in the box
 * from (x0, y0) takes one of its layer's colours, darkest to brightest, a step brighter or darker
 * as the light breathes this frame, a cell or two on its own.
 */
export function glimmer(
  layer: MotionLayer,
  x0: number,
  y0: number,
  width: number,
  height: number,
  frame: number,
  seed: number,
) {
  const step = frame >> 1;
  const roll = hash(seed, step);
  const shift = roll < 0.22 ? -1 : roll > 0.84 ? 1 : 0;
  const last = layer.colours.length - 1;
  for (let y = y0; y < y0 + height; y++) {
    for (let x = x0; x < x0 + width; x++) {
      const tone = layer.toneAt(x, y);
      if (tone < 0) continue;
      const own = hash(x * 53 + y, step + seed);
      const next = Math.max(
        0,
        Math.min(last, tone + shift + (own > 0.93 ? 1 : own < 0.05 ? -1 : 0)),
      );
      const colour = layer.colours[next];
      if (next !== tone && colour) layer.set(x, y, colour);
    }
  }
}

/**
 * What passes in a window's sky at an hour, in colours its light leaves as they are: drawn only
 * over the art's cells `over` (the sky as painted), so what stands in the view stays in front.
 */
export interface SkyLife {
  readonly over: readonly string[];
  readonly cloud?: readonly [body: string, shade: string];
  readonly bird?: string;
  readonly star?: string;
}

export type SkyLives = Readonly<Record<CozyTime, SkyLife>>;

/** A cloud's cells from its rows, the top first: `#` its body, `s` its shade. */
function cloudOf(...rows: readonly string[]) {
  const cells: (readonly [da: number, dz: number, shade: boolean])[] = [];
  rows.forEach((row, line) => {
    for (let da = 0; da < row.length; da++)
      if (row[da] !== " ") cells.push([da, rows.length - 1 - line, row[da] === "s"]);
  });
  return { cells, width: Math.max(...rows.map((row) => row.length)) };
}

const CLOUDS = [
  cloudOf("  ###  ", " ##### ", "#######", " sssss "),
  cloudOf(" ## ", "####", " ss "),
] as const;
/** A cloud moves a pixel every two seconds; a bird crosses, flapping, every half a minute. */
const CLOUD_FRAMES = 30;
const BIRD_TRIP = 480;
const STARS = 8;

function skyPixel(
  view: MotionLayer,
  { wall, a0, a1, z0, z1 }: WallRect,
  a: number,
  z: number,
  colour: string,
  over: readonly string[],
) {
  if (a < a0 || a >= a1 || z < z0 || z >= z1) return;
  const x = wallX(wall, a),
    y = wallY(wall, a, z),
    art = view.colourAt(x, y);
  if (art !== null && art !== colour && over.includes(art)) view.set(x, y, colour);
}

/**
 * A window's sky alive in `glass`: clouds drifting high in it, a bird crossing it by day, stars
 * twinkling at night, as `life` has them at this hour.
 */
export function paintSkyLife(
  view: MotionLayer,
  glass: WallRect,
  life: SkyLife,
  frame: number,
  seed: number,
) {
  const { a0, a1, z0, z1 } = glass,
    { over, cloud, bird, star } = life,
    height = z1 - z0;
  if (cloud) {
    for (let index = 0; index < CLOUDS.length; index++) {
      const { cells, width } = CLOUDS[index]!,
        span = a1 - a0 + width,
        travel =
          Math.floor(frame / CLOUD_FRAMES) +
          Math.floor(hash(seed, index) * span) +
          index * (span >> 1),
        a = a0 - width + (travel % span),
        z = z1 - 4 - Math.floor(hash(seed + index, Math.floor(travel / span)) * height * 0.3);
      for (let cell = 0; cell < cells.length; cell++) {
        const [da, dz, shade] = cells[cell]!;
        skyPixel(view, glass, a + da, z + dz, shade ? cloud[1] : cloud[0], over);
      }
    }
  }
  const trip = Math.floor(frame / BIRD_TRIP),
    age = frame % BIRD_TRIP,
    a = a1 + 1 - Math.floor(age / 3);
  if (bird && a > a0 - 2) {
    const z = z1 - 5 - Math.floor(hash(seed + 5, trip) * height * 0.35) + ((age >> 4) & 1),
      up = (age >> 2) & 1;
    skyPixel(view, glass, a, z, bird, over);
    skyPixel(view, glass, a - 1, z + up, bird, over);
    skyPixel(view, glass, a + 1, z + up, bird, over);
  }
  if (!star) return;
  for (let index = 0; index < STARS; index++) {
    if (hash(seed + index, (frame + index * 5) >> 4) < 0.3) continue;
    skyPixel(
      view,
      glass,
      a0 + 1 + Math.floor(hash(seed, index + 20) * (a1 - a0 - 2)),
      z0 + Math.floor(height * (0.4 + 0.58 * hash(seed, index + 40))),
      star,
      over,
    );
  }
}

/** The frame of a room's motion at `time` (ms): about 15 a second. */
export const motionFrame = (time: number) => Math.floor(time / (1000 / 15));
