import type { PixelRect } from "./floatingWindow";

/** The step the scene's movable elements snap to while they are dragged. */
const GRID = 16;
/** The room kept between two movable elements. */
export const GAP = 8;

/** `value`, in a space whose grid starts at `origin`, moved to the nearest grid line. */
export const snapToGrid = (value: number, origin = 0) =>
  Math.round((value - origin) / GRID) * GRID + origin;

// Blocks are placed in percentages, so a block laid flush against another lands a hair off.
const SLACK = 0.5;

/** Whether two rects come closer than `gap` to each other. */
export function overlaps(a: PixelRect, b: PixelRect, gap = GAP): boolean {
  const room = gap - SLACK;
  return (
    a.x < b.x + b.width + room &&
    b.x < a.x + a.width + room &&
    a.y < b.y + b.height + room &&
    b.y < a.y + a.height + room
  );
}

export const overlapsAny = (rect: PixelRect, others: ReadonlyArray<PixelRect>) =>
  others.some((other) => overlaps(rect, other));

const within = (value: number, min: number, max: number) => value >= min && value <= max;

/**
 * Where `rect`, same size, can sit nearest to where it is without coming closer than `GAP` to any
 * of `others`, inside `bounds`; null when no place is free. Besides its own place, it tries every
 * place flush against a side of another rect, so a dragged element slides along its neighbors.
 */
export function nearestFreePlace(
  rect: PixelRect,
  others: ReadonlyArray<PixelRect>,
  bounds: PixelRect,
): PixelRect | null {
  const minX = bounds.x;
  const maxX = bounds.x + bounds.width - rect.width;
  const minY = bounds.y;
  const maxY = bounds.y + bounds.height - rect.height;
  const xs = [rect.x, minX, maxX];
  const ys = [rect.y, minY, maxY];
  for (const other of others) {
    xs.push(other.x - GAP - rect.width, other.x + other.width + GAP);
    ys.push(other.y - GAP - rect.height, other.y + other.height + GAP);
  }
  let best: PixelRect | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const x of xs) {
    if (!within(x, minX, maxX)) continue;
    for (const y of ys) {
      if (!within(y, minY, maxY)) continue;
      const distance = Math.hypot(x - rect.x, y - rect.y);
      if (distance >= bestDistance) continue;
      const candidate = { ...rect, x, y };
      if (overlapsAny(candidate, others)) continue;
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}
