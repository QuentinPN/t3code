import type { PixelRect } from "../model/floatingWindow";

/** Marks an element the scene's movable elements keep clear of: windows and toolbar blocks. */
const OBSTACLE_ATTRIBUTE = "data-codedesk-obstacle";
/** Marks the element whose top-left corner the magnetic grid starts at. */
const STAGE_ATTRIBUTE = "data-codedesk-stage";

/**
 * What a drag of `self` must keep clear of and where the grid starts, both in the coordinates of
 * `space`, the element `self` is positioned in. Read once when the drag starts: the others hold
 * still while it runs.
 */
export function readMagneticLayout(self: Element, space: Element) {
  const origin = space.getBoundingClientRect();
  const stage = self.closest(`[${STAGE_ATTRIBUTE}]`);
  const start = stage?.getBoundingClientRect() ?? origin;
  const obstacles: PixelRect[] = [];
  for (const other of (stage ?? space).querySelectorAll(`[${OBSTACLE_ATTRIBUTE}]`)) {
    if (other === self || other.contains(self) || self.contains(other)) continue;
    const box = other.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    obstacles.push({
      x: box.left - origin.left,
      y: box.top - origin.top,
      width: box.width,
      height: box.height,
    });
  }
  return {
    obstacles,
    gridOrigin: { x: start.left - origin.left, y: start.top - origin.top },
  };
}
