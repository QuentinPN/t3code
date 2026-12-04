import { describe, expect, it } from "vite-plus/test";

import {
  clampWindowRect,
  defaultWindowRect,
  fromFractions,
  moveWindowRect,
  resizeWindowRect,
  toFractions,
} from "./threadWindow.ts";

const SCENE = { width: 1000, height: 800 };
const RECT = { x: 100, y: 100, width: 440, height: 420 };

describe("threadWindow", () => {
  it("opens on the right of the scene, vertically centered", () => {
    expect(defaultWindowRect(SCENE)).toEqual({ x: 536, y: 190, width: 440, height: 420 });
  });

  it("fills a scene smaller than the window", () => {
    expect(defaultWindowRect({ width: 400, height: 300 })).toEqual({
      x: 0,
      y: 0,
      width: 400,
      height: 300,
    });
  });

  it("pushes a window back inside the scene", () => {
    expect(clampWindowRect({ x: 900, y: -50, width: 440, height: 420 }, SCENE)).toEqual({
      x: 560,
      y: 0,
      width: 440,
      height: 420,
    });
  });

  it("moves without leaving the scene", () => {
    expect(moveWindowRect(RECT, -500, 20, SCENE)).toEqual({ ...RECT, x: 0, y: 120 });
  });

  it("grows from the west edge and keeps the east edge", () => {
    expect(resizeWindowRect(RECT, "w", -50, 0, SCENE)).toEqual({ ...RECT, x: 50, width: 490 });
  });

  it("stops at the minimum width with the east edge fixed", () => {
    expect(resizeWindowRect(RECT, "w", 100, 0, SCENE)).toEqual({ ...RECT, x: 120, width: 420 });
  });

  it("stops at the scene's edges", () => {
    const rect = resizeWindowRect(RECT, "se", 5000, 5000, SCENE);
    expect(rect.x + rect.width).toBe(SCENE.width);
    expect(rect.y + rect.height).toBe(SCENE.height);
  });

  it("restores a saved window in a smaller scene, inside it", () => {
    const saved = toFractions({ x: 500, y: 400, width: 440, height: 400 }, SCENE);
    expect(fromFractions(saved, { width: 500, height: 400 })).toEqual({
      x: 80,
      y: 40,
      width: 420,
      height: 360,
    });
  });
});
