import { describe, expect, it } from "vite-plus/test";

import { SIDEBAR_WINDOW, snapWindowRect } from "./floatingWindow.ts";
import { GAP, nearestFreePlace, overlaps, snapToGrid } from "./magneticGrid.ts";

const BOUNDS = { x: 0, y: 0, width: 1000, height: 800 };
const BOX = { x: 100, y: 100, width: 200, height: 100 };

describe("magneticGrid", () => {
  it("snaps to the nearest grid line from the grid's origin", () => {
    expect(snapToGrid(23)).toBe(16);
    expect(snapToGrid(25)).toBe(32);
    expect(snapToGrid(25, 4)).toBe(20);
  });

  it("counts rects closer than the gap as overlapping", () => {
    expect(overlaps(BOX, { ...BOX, x: 300 + GAP - 1 })).toBe(true);
    expect(overlaps(BOX, { ...BOX, x: 300 + GAP - 0.01 })).toBe(false);
    expect(overlaps(BOX, { ...BOX, x: 300 + GAP })).toBe(false);
  });

  it("keeps a rect that is clear where it is", () => {
    expect(nearestFreePlace(BOX, [{ ...BOX, x: 600 }], BOUNDS)).toEqual(BOX);
  });

  it("pushes a rect onto the nearest free side of the one it lands on", () => {
    const other = { x: 280, y: 90, width: 300, height: 400 };
    expect(nearestFreePlace(BOX, [other], BOUNDS)).toEqual({ ...BOX, x: 280 - GAP - 200 });
  });

  it("never pushes a rect out of its bounds", () => {
    const other = { x: 0, y: 0, width: 150, height: 800 };
    expect(nearestFreePlace({ ...BOX, x: 20 }, [other], BOUNDS)).toEqual({
      ...BOX,
      x: 150 + GAP,
    });
  });

  it("finds no place when the others fill the bounds", () => {
    expect(nearestFreePlace(BOX, [BOUNDS], BOUNDS)).toBeNull();
  });

  it("snaps a moved window's corner and a resized window's dragged edge", () => {
    const scene = { width: 1000, height: 800 };
    const rect = { x: 21, y: 59, width: 301, height: 400 };
    expect(snapWindowRect(SIDEBAR_WINDOW, rect, "move", scene)).toEqual({ ...rect, x: 16, y: 64 });
    expect(snapWindowRect(SIDEBAR_WINDOW, rect, "e", scene)).toEqual({ ...rect, width: 299 });
    expect(snapWindowRect(SIDEBAR_WINDOW, rect, "w", scene)).toEqual({
      ...rect,
      x: 16,
      width: 306,
    });
  });
});
