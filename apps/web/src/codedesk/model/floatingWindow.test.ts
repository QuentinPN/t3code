import { describe, expect, it } from "vite-plus/test";

import {
  clampWindowRect,
  defaultWindowRect,
  fromFractions,
  moveWindowRect,
  resizeWindowRect,
  SIDEBAR_WINDOW,
  THREAD_WINDOW,
  toFractions,
} from "./floatingWindow.ts";

const SCENE = { width: 1000, height: 800 };
const RECT = { x: 100, y: 100, width: 440, height: 420 };

describe("floatingWindow", () => {
  it("opens the thread on the right of the scene, vertically centered", () => {
    expect(defaultWindowRect(THREAD_WINDOW, SCENE)).toEqual({
      x: 536,
      y: 190,
      width: 440,
      height: 420,
    });
  });

  it("opens the sidebar along the left edge, below the toolbar, down to the bottom margin", () => {
    expect(defaultWindowRect(SIDEBAR_WINDOW, SCENE)).toEqual({
      x: 12,
      y: 60,
      width: 300,
      height: 728,
    });
  });

  it("keeps the sidebar at its minimum height in a short scene", () => {
    const rect = defaultWindowRect(SIDEBAR_WINDOW, { width: 1000, height: 340 });
    expect(rect.height).toBe(320);
    expect(rect.y + rect.height).toBeLessThanOrEqual(340);
  });

  it("fills a scene smaller than the window", () => {
    expect(defaultWindowRect(THREAD_WINDOW, { width: 400, height: 300 })).toEqual({
      x: 0,
      y: 0,
      width: 400,
      height: 300,
    });
  });

  it("pushes a window back inside the scene", () => {
    expect(
      clampWindowRect(THREAD_WINDOW, { x: 900, y: -50, width: 440, height: 420 }, SCENE),
    ).toEqual({ x: 560, y: 0, width: 440, height: 420 });
  });

  it("moves without leaving the scene", () => {
    expect(moveWindowRect(THREAD_WINDOW, RECT, -500, 20, SCENE)).toEqual({
      ...RECT,
      x: 0,
      y: 120,
    });
  });

  it("grows from the west edge and keeps the east edge", () => {
    expect(resizeWindowRect(THREAD_WINDOW, RECT, "w", -50, 0, SCENE)).toEqual({
      ...RECT,
      x: 50,
      width: 490,
    });
  });

  it("stops at the window's own minimum width with the east edge fixed", () => {
    expect(resizeWindowRect(THREAD_WINDOW, RECT, "w", 100, 0, SCENE)).toEqual({
      ...RECT,
      x: 120,
      width: 420,
    });
    expect(resizeWindowRect(SIDEBAR_WINDOW, RECT, "w", 300, 0, SCENE)).toEqual({
      ...RECT,
      x: 300,
      width: 240,
    });
  });

  it("stops at the scene's edges", () => {
    const rect = resizeWindowRect(THREAD_WINDOW, RECT, "se", 5000, 5000, SCENE);
    expect(rect.x + rect.width).toBe(SCENE.width);
    expect(rect.y + rect.height).toBe(SCENE.height);
  });

  it("restores a saved window in a smaller scene, inside it", () => {
    const saved = toFractions({ x: 500, y: 400, width: 440, height: 400 }, SCENE);
    expect(fromFractions(THREAD_WINDOW, saved, { width: 500, height: 400 })).toEqual({
      x: 80,
      y: 40,
      width: 420,
      height: 360,
    });
  });
});
