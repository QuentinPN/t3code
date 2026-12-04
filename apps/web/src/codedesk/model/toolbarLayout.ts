import type { CSSProperties } from "react";

import type { Size } from "./floatingWindow";

const TOOLBAR_BLOCKS = ["view", "radio", "search", "usage", "tools"] as const;
export type ToolbarBlockId = (typeof TOOLBAR_BLOCKS)[number];

/**
 * A block the user moved: where it sits as fractions of the room left around it (0 at the left
 * or top edge, 1 at the right or bottom), and how much it is scaled. Fractions of the free room
 * keep the block inside the scene at any size without measuring it on each render.
 */
export interface BlockPlacement {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  /** Set once the block is stretched: its width in CSS pixels, before the scale. */
  readonly width?: number;
}

export const MIN_BLOCK_SCALE = 0.75;
export const MAX_BLOCK_SCALE = 1.5;

const between = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const share = (offset: number, free: number) => (free > 0 ? between(offset / free, 0, 1) : 0);

/**
 * The placement that puts a block's box, `box` big as drawn at `scale`, with its top-left corner
 * `left` and `top` pixels into `area`, kept inside it.
 */
export function placementAt(
  left: number,
  top: number,
  box: Size,
  area: Size,
  scale: number,
): BlockPlacement {
  return {
    x: share(left, area.width - box.width),
    y: share(top, area.height - box.height),
    scale: between(scale, MIN_BLOCK_SCALE, MAX_BLOCK_SCALE),
  };
}

/**
 * Left at x of the area and pulled back by x of its own width, the block's box spans exactly the
 * free room; scaling from the same point keeps that true for the box as drawn.
 */
export function placementStyle({ x, y, scale, width }: BlockPlacement): CSSProperties {
  return {
    position: "absolute",
    ...(width === undefined ? {} : { width }),
    left: `${x * 100}%`,
    top: `${y * 100}%`,
    transform: `translate(${-x * 100}%, ${-y * 100}%) scale(${scale})`,
    transformOrigin: `${x * 100}% ${y * 100}%`,
  };
}

/**
 * The placement of a block scaled from `from` to `to` with its top-left corner kept: the scale
 * stays within its bounds and small enough for the block to fit the area.
 */
export function scaledPlacement(
  left: number,
  top: number,
  box: Size,
  area: Size,
  from: number,
  to: number,
): BlockPlacement {
  const fits = Math.min(MAX_BLOCK_SCALE, (from * area.width) / box.width);
  const scale = between(to, MIN_BLOCK_SCALE, Math.max(MIN_BLOCK_SCALE, fits));
  const drawn = { width: (box.width * scale) / from, height: (box.height * scale) / from };
  return placementAt(left, top, drawn, area, scale);
}
