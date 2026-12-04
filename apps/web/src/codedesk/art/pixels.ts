// Derived from OpenSpace src/room/cozy/pixels.ts (MIT, see ../NOTICE): a grid of colour cells in a
// room's own pixels, each part drawn on a layer of its own and outlined before it is laid on the
// rest, then painted on a canvas in runs. Boxes stand on the floor; lines and patches go on their
// faces and on the two back walls, in room units (two units across are one pixel down).
import { ORIGIN, ROOM_BOX } from "../model/geometry.ts";

export type Cell = string | null;
/** A colour and its tones: light, base, dark. */
export type Tones = readonly [string, string, string];

export class PixelGrid {
  cells: Cell[];
  readonly x0: number;
  readonly y0: number;
  readonly width: number;
  readonly height: number;
  constructor(x0: number, y0: number, width: number, height: number) {
    this.x0 = x0;
    this.y0 = y0;
    this.width = width;
    this.height = height;
    this.cells = Array.from<Cell>({ length: width * height }).fill(null);
  }

  private index(x: number, y: number): number {
    const column = Math.floor(x) - this.x0;
    const row = Math.floor(y) - this.y0;
    return column < 0 || row < 0 || column >= this.width || row >= this.height
      ? -1
      : row * this.width + column;
  }

  /** `clip`: only over cells of these colours (null for empty ones). */
  set(x: number, y: number, colour: Cell, clip?: readonly Cell[]) {
    const index = this.index(x, y);
    if (index < 0 || (clip && !clip.includes(this.cells[index] ?? null))) return;
    this.cells[index] = colour;
  }

  get(x: number, y: number): Cell {
    const index = this.index(x, y);
    return index < 0 ? null : (this.cells[index] ?? null);
  }

  rect(x: number, y: number, width: number, height: number, colour: Cell, clip?: readonly Cell[]) {
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) this.set(x + column, y + row, colour, clip);
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, colour: Cell, clip?: readonly Cell[]) {
    for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1; y++) {
      for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, colour, clip);
      }
    }
  }

  /** An ellipse turned by `angle` (radians). */
  turnedEllipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    angle: number,
    colour: Cell,
    clip?: readonly Cell[],
  ) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const reach = Math.ceil(Math.max(rx, ry)) + 1;
    for (let y = Math.floor(cy) - reach; y <= Math.floor(cy) + reach; y++) {
      for (let x = Math.floor(cx) - reach; x <= Math.floor(cx) + reach; x++) {
        const px = x + 0.5 - cx;
        const py = y + 0.5 - cy;
        const a = (px * cos + py * sin) / rx;
        const b = (-px * sin + py * cos) / ry;
        if (a * a + b * b <= 1) this.set(x, y, colour, clip);
      }
    }
  }

  points(list: ReadonlyArray<readonly [number, number]>, colour: Cell, clip?: readonly Cell[]) {
    for (const [x, y] of list) this.set(x, y, colour, clip);
  }

  line(x0: number, y0: number, x1: number, y1: number, colour: Cell) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (let step = 0; step <= steps; step++) {
      this.set(
        Math.round(x0 + ((x1 - x0) * step) / steps),
        Math.round(y0 + ((y1 - y0) * step) / steps),
        colour,
      );
    }
  }

  /** Rows of letters, each letter a colour of `colours` (others left as they are). */
  pattern(
    x: number,
    y: number,
    rows: readonly string[],
    colours: Readonly<Record<string, string>>,
  ) {
    rows.forEach((row, line) => {
      [...row].forEach((letter, column) => {
        const colour = colours[letter];
        if (colour !== undefined) this.set(x + column, y + line, colour);
      });
    });
  }

  /** A one-pixel line of `colour` around everything drawn. */
  outline(colour: string): this {
    const { width, height, cells } = this;
    const next = cells.slice();
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = y * width + x;
        if (cells[index]) continue;
        if (
          (x > 0 && cells[index - 1]) ||
          (x < width - 1 && cells[index + 1]) ||
          (y > 0 && cells[index - width]) ||
          (y < height - 1 && cells[index + width])
        ) {
          next[index] = colour;
        }
      }
    }
    this.cells = next;
    return this;
  }

  /** Only the line of `colour` around everything drawn: what the pointer is on. */
  ring(colour: string): this {
    const inside = this.cells.map((cell) => cell !== null);
    this.outline(colour);
    this.cells = this.cells.map((cell, index) => (inside[index] ? null : cell));
    return this;
  }

  /** Lays what another grid holds over this one. */
  merge(other: PixelGrid) {
    for (let y = 0; y < other.height; y++) {
      for (let x = 0; x < other.width; x++) {
        const colour = other.cells[y * other.width + x];
        if (colour) this.set(x + other.x0, y + other.y0, colour);
      }
    }
  }

  /** Every colour changed by `change`, told where the cell is. */
  recolour(change: (colour: string, x: number, y: number) => string) {
    this.cells = this.cells.map((colour, index) =>
      colour
        ? change(colour, this.x0 + (index % this.width), this.y0 + Math.floor(index / this.width))
        : colour,
    );
  }

  /** Paints the grid with its own top left corner at (x, y), in runs of one colour. */
  paint(context: CanvasRenderingContext2D, x = this.x0, y = this.y0) {
    for (let row = 0; row < this.height; row++) {
      let column = 0;
      while (column < this.width) {
        const colour = this.cells[row * this.width + column];
        if (!colour) {
          column++;
          continue;
        }
        let end = column + 1;
        while (end < this.width && this.cells[row * this.width + end] === colour) end++;
        context.fillStyle = colour;
        context.fillRect(x + column, y + row, end - column, 1);
        column = end;
      }
    }
  }
}

export const roomGrid = () => new PixelGrid(0, 0, ROOM_BOX.width, ROOM_BOX.height);

/** Draws something on a layer of its own, outlines it, then lays it on `grid`. */
export function outlined(grid: PixelGrid, draw: (layer: PixelGrid) => void, colour: string) {
  const layer = new PixelGrid(grid.x0, grid.y0, grid.width, grid.height);
  draw(layer);
  layer.outline(colour);
  grid.merge(layer);
}

const hexOf = (value: number) =>
  Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, "0");
export const channelsOf = (hex: string): [number, number, number] => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};
export const hexFrom = (channels: readonly number[]) => `#${channels.map(hexOf).join("")}`;

const scaled = new Map<string, string>();
/** A hex colour, each channel times `factor` (darker below 1), as hex again. */
export function tint(hex: string, factor: number): string {
  const key = `${hex}*${factor}`;
  let value = scaled.get(key);
  if (!value) {
    value = hexFrom(channelsOf(hex).map((channel) => channel * factor));
    scaled.set(key, value);
  }
  return value;
}

/** The `index`th of `list`, going round it: one of a few tones for each plank, book or brick. */
export const cycled = <T>(list: readonly [T, ...T[]], index: number): T =>
  list[((index % list.length) + list.length) % list.length] ?? list[0];

/** Something that takes single pixels: a grid, or a canvas. */
export interface PixelTarget {
  set(x: number, y: number, colour: string): void;
}

// The floor is drawn in pairs of columns, one pixel down every two across: the pair k shows, on
// the row ORIGIN.y + y, the floor at (u, v) = (y + k + 1, y - k).
const across = (x: number) => Math.floor((x - ORIGIN.x) / 2);

/** The floor's point (u, v) shown by the pixel (x, y). */
function floorAt(x: number, y: number): [number, number] {
  const k = across(x);
  return [y - ORIGIN.y + k + 1, y - ORIGIN.y - k];
}

function rowsOf(k: number, u0: number, u1: number, v0: number, v1: number) {
  return { top: Math.max(v0 + k, u0 - k - 1), bottom: Math.min(v1 + k, u1 - k - 1) };
}

function pairsOf(u0: number, u1: number, v0: number, v1: number): number[] {
  const pairs: number[] = [];
  for (let k = Math.floor((u0 - v1) / 2) - 1; k <= Math.ceil((u1 - v0) / 2) + 1; k++) pairs.push(k);
  return pairs;
}

/**
 * A box standing on the floor from (u0, v0) to (u1, v1), from `z` to `z + height` pixels up: its
 * top and its two faces in `tones`; `edge`: a lit line along its front edge.
 */
export function box(
  grid: PixelGrid,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z: number,
  height: number,
  tones: Tones,
  edge?: string,
) {
  for (const k of pairsOf(u0, u1, v0, v1)) {
    const { top: a, bottom: b } = rowsOf(k, u0, u1, v0, v1);
    if (a >= b) continue;
    const side = v1 + k < u1 - k - 1 ? tones[1] : tones[2];
    for (const x of [ORIGIN.x + 2 * k, ORIGIN.x + 2 * k + 1]) {
      for (let y = a; y < b; y++) grid.set(x, ORIGIN.y + y - z - height, tones[0]);
      if (edge && b - a > 1) grid.set(x, ORIGIN.y + b - 1 - z - height, edge);
      for (let y = b; y < b + height; y++) grid.set(x, ORIGIN.y + y - z - height, side);
    }
  }
}

export const outlinedBox = (
  grid: PixelGrid,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z: number,
  height: number,
  tones: Tones,
  outline: string,
  edge?: string,
) => outlined(grid, (layer) => box(layer, u0, u1, v0, v1, z, height, tones, edge), outline);

/** Darkens the floor under a footprint by `factor`. */
export function shadeFloor(
  grid: PixelGrid,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  factor: number,
) {
  for (const k of pairsOf(u0, u1, v0, v1)) {
    const { top: a, bottom: b } = rowsOf(k, u0, u1, v0, v1);
    for (const x of [ORIGIN.x + 2 * k, ORIGIN.x + 2 * k + 1]) {
      for (let y = a; y < b; y++) {
        const colour = grid.get(x, ORIGIN.y + y);
        if (colour) grid.set(x, ORIGIN.y + y, tint(colour, factor));
      }
    }
  }
}

/** A line on the face that looks to the bottom left (the plane v = `v1`), from u `ua` to `ub`. */
export function onLeftFace(
  target: PixelTarget,
  v1: number,
  ua: number,
  ub: number,
  z: number,
  colour: string,
) {
  for (let x = ORIGIN.x + ua - v1; x < ORIGIN.x + ub - v1; x++) {
    target.set(x, ORIGIN.y + v1 + across(x) - 1 - z, colour);
  }
}

/** A line on the face that looks to the bottom right (the plane u = `u1`), from v `va` to `vb`. */
export function onRightFace(
  target: PixelTarget,
  u1: number,
  va: number,
  vb: number,
  z: number,
  colour: string,
) {
  for (let x = ORIGIN.x + u1 - vb; x < ORIGIN.x + u1 - va; x++) {
    target.set(x, ORIGIN.y + u1 - across(x) - 2 - z, colour);
  }
}

export function patchOnLeftFace(
  target: PixelTarget,
  v1: number,
  ua: number,
  ub: number,
  z0: number,
  z1: number,
  colour: string,
) {
  for (let z = z0; z < z1; z++) onLeftFace(target, v1, ua, ub, z, colour);
}

export function patchOnRightFace(
  target: PixelTarget,
  u1: number,
  va: number,
  vb: number,
  z0: number,
  z1: number,
  colour: string,
) {
  for (let z = z0; z < z1; z++) onRightFace(target, u1, va, vb, z, colour);
}

/** A colour at each point, none for a gap. */
type Shade = (a: number, z: number) => string | null | undefined;

export function fillLeftFace(
  target: PixelTarget,
  v1: number,
  a0: number,
  a1: number,
  z0: number,
  z1: number,
  colour: Shade,
) {
  for (let a = a0; a < a1; a++) {
    for (let z = z0; z < z1; z++) {
      const value = colour(a, z);
      if (value) onLeftFace(target, v1, a, a + 1, z, value);
    }
  }
}

export function fillRightFace(
  target: PixelTarget,
  u1: number,
  a0: number,
  a1: number,
  z0: number,
  z1: number,
  colour: Shade,
) {
  for (let a = a0; a < a1; a++) {
    for (let z = z0; z < z1; z++) {
      const value = colour(a, z);
      if (value) onRightFace(target, u1, a, a + 1, z, value);
    }
  }
}

/** A flat top from (u0, v0) to (u1, v1), `z` pixels up, each point coloured by `colour`. */
export function fillTop(
  grid: PixelGrid,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z: number,
  colour: (u: number, v: number) => string | null | undefined,
) {
  for (
    let y = ORIGIN.y + Math.floor((u0 + v0) / 2) - z - 2;
    y <= ORIGIN.y + Math.ceil((u1 + v1) / 2) - z + 2;
    y++
  ) {
    for (let x = ORIGIN.x + u0 - v1 - 2; x <= ORIGIN.x + u1 - v0 + 2; x++) {
      const [u, v] = floorAt(x, y + z);
      if (u < u0 || v < v0 || u >= u1 || v >= v1) continue;
      const value = colour(u, v);
      if (value) grid.set(x, y, value);
    }
  }
}

/** The two back walls: 'left' is the plane u = 0 (`a` runs along v), 'right' the plane v = 0. */
export type Wall = "left" | "right";

export function wallPatch(
  target: PixelTarget,
  wall: Wall,
  a0: number,
  a1: number,
  z0: number,
  z1: number,
  colour: string,
) {
  if (wall === "left") patchOnRightFace(target, 0, a0, a1, z0, z1, colour);
  else patchOnLeftFace(target, 0, a0, a1, z0, z1, colour);
}

export function fillWall(
  target: PixelTarget,
  wall: Wall,
  a0: number,
  a1: number,
  z0: number,
  z1: number,
  colour: Shade,
) {
  if (wall === "left") fillRightFace(target, 0, a0, a1, z0, z1, colour);
  else fillLeftFace(target, 0, a0, a1, z0, z1, colour);
}

export const wallPixel = (target: PixelTarget, wall: Wall, a: number, z: number, colour: string) =>
  wallPatch(target, wall, a, a + 1, z, z + 1, colour);

/** `within`: [a0, a1, z0, z1], the part of the wall it is cut to. */
export function wallEllipse(
  target: PixelTarget,
  wall: Wall,
  ca: number,
  cz: number,
  ra: number,
  rz: number,
  colour: string,
  within?: readonly [number, number, number, number],
) {
  for (let a = Math.floor(ca - ra) - 1; a <= ca + ra + 1; a++) {
    for (let z = Math.floor(cz - rz) - 1; z <= cz + rz + 1; z++) {
      if (within && (a < within[0] || a >= within[1] || z < within[2] || z >= within[3])) continue;
      const dx = (a + 0.5 - ca) / ra;
      const dz = (z + 0.5 - cz) / rz;
      if (dx * dx + dz * dz <= 1) wallPixel(target, wall, a, z, colour);
    }
  }
}

/** The column of a point of a back wall, `a` along it. */
export const wallX = (wall: Wall, a: number) => (wall === "left" ? ORIGIN.x - 1 - a : ORIGIN.x + a);

/** The row of a point of a back wall, `a` along it and `z` up. */
export const wallY = (wall: Wall, a: number, z: number) =>
  wall === "left"
    ? ORIGIN.y - across(ORIGIN.x - 1 - a) - 2 - z
    : ORIGIN.y + across(ORIGIN.x + a) - 1 - z;

/** Where a point of a back wall (`a` along it, `z` up) is in the room's box. */
export function wallPoint(wall: Wall, a: number, z: number): [number, number] {
  return [wallX(wall, a), wallY(wall, a, z)];
}

/** Something drawn alone in a room's box: the same function each time. */
export type Painter = (grid: PixelGrid) => void;

/** Single pixels on a canvas, in the room's pixels. */
export const canvasTarget = (context: CanvasRenderingContext2D): PixelTarget => ({
  set(x, y, colour) {
    context.fillStyle = colour;
    context.fillRect(x, y, 1, 1);
  },
});

/** What a grid holds on a grid just big enough for it, at the same place. */
export function trimmed(grid: PixelGrid): PixelGrid {
  let [left, top, right, bottom] = [grid.width, grid.height, -1, -1];
  grid.cells.forEach((colour, index) => {
    if (!colour) return;
    const x = index % grid.width;
    const y = Math.floor(index / grid.width);
    [left, top] = [Math.min(left, x), Math.min(top, y)];
    [right, bottom] = [Math.max(right, x), Math.max(bottom, y)];
  });
  if (right < 0) return new PixelGrid(grid.x0, grid.y0, 0, 0);
  const out = new PixelGrid(grid.x0 + left, grid.y0 + top, right - left + 1, bottom - top + 1);
  out.merge(grid);
  return out;
}

/** What a grid paints, on a canvas just big enough for it, and where its top left corner goes. */
export interface Sprite {
  readonly canvas: HTMLCanvasElement;
  readonly x: number;
  readonly y: number;
}

export function spriteOf(grid: PixelGrid): Sprite {
  const own = trimmed(grid);
  return { canvas: gridCanvas(own), x: own.x0, y: own.y0 };
}

/** A grid on a canvas of its own size, mirrored left to right if asked. */
export function gridCanvas(grid: PixelGrid, mirrored = false): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = grid.width;
  canvas.height = grid.height;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  if (mirrored) context.setTransform(-1, 0, 0, 1, grid.width, 0);
  grid.paint(context, 0, 0);
  return canvas;
}
