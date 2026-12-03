import type { Point } from "./camera";

export interface HitBox {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Draw order: the highest `z` is on top and wins a hit. */
  readonly z: number;
}

/** The top-most box containing `point` (world coordinates), or null. Of equal `z`, the later box wins. */
export function hitTest(boxes: readonly HitBox[], point: Point): HitBox | null {
  let top: HitBox | null = null;
  for (const box of boxes) {
    const inside =
      point.x >= box.x && point.x < box.x + box.w && point.y >= box.y && point.y < box.y + box.h;
    if (inside && (top === null || box.z >= top.z)) top = box;
  }
  return top;
}
