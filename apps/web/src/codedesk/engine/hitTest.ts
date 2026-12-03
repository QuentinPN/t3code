import type { Point } from "./camera";

export interface HitBox {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Draw order: the highest `z` is on top and wins a hit. */
  readonly z: number;
  /** Within the box, whether the point is on what is drawn there; the whole box if left out. */
  readonly contains?: (point: Point) => boolean;
}

/**
 * The top-most box containing `point` (world coordinates), or null. Of equal `z`, the later box
 * wins. A box whose shape the point misses lets it through to the boxes under it.
 */
export function hitTest(boxes: readonly HitBox[], point: Point): HitBox | null {
  let top: HitBox | null = null;
  for (const box of boxes) {
    const inside =
      point.x >= box.x && point.x < box.x + box.w && point.y >= box.y && point.y < box.y + box.h;
    if (!inside || (top !== null && box.z < top.z)) continue;
    if (box.contains?.(point) ?? true) top = box;
  }
  return top;
}
