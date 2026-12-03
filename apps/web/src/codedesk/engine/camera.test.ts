import { describe, expect, it } from "vite-plus/test";

import {
  DEFAULT_CAMERA,
  MAX_ZOOM,
  MIN_ZOOM,
  clampCamera,
  computeView,
  panCamera,
  toScreen,
  toWorld,
  zoomCamera,
  type Viewport,
} from "./camera";

const viewport: Viewport = {
  size: { width: 600, height: 400 },
  world: { width: 200, height: 100 },
  dpr: 2,
};

describe("computeView", () => {
  it("fits the world at a whole number of device pixels per unit and centers it", () => {
    const { scale, left, top } = computeView(viewport, DEFAULT_CAMERA);
    // fit 3 CSS px per unit, 6 device px at dpr 2
    expect(scale * viewport.dpr).toBe(6);
    expect(left).toBe(0);
    expect(top).toBe(50);
  });

  it("keeps the scale a whole number of device pixels at any zoom", () => {
    for (const zoom of [0.5, 0.77, 1.3, 2.9, 4]) {
      const { scale } = computeView(viewport, { ...DEFAULT_CAMERA, zoom });
      expect(Number.isInteger(scale * viewport.dpr)).toBe(true);
    }
  });
});

describe("coordinates", () => {
  it("round-trips between screen and world", () => {
    const view = computeView(viewport, { x: 37, y: -21, zoom: 1.4 });
    const world = { x: 123.5, y: 41 };
    const back = toWorld(view, toScreen(view, world));
    expect(back.x).toBeCloseTo(world.x, 9);
    expect(back.y).toBeCloseTo(world.y, 9);
  });
});

describe("zoomCamera", () => {
  it("keeps the world point under the pointer in place", () => {
    const anchor = { x: 320, y: 210 };
    const before = toWorld(computeView(viewport, DEFAULT_CAMERA), anchor);
    const zoomed = zoomCamera(viewport, DEFAULT_CAMERA, 1.2, anchor);
    const after = toScreen(computeView(viewport, zoomed), before);
    // the origin snaps to a device pixel: half a device pixel of slack
    expect(Math.abs(after.x - anchor.x)).toBeLessThanOrEqual(0.5 / viewport.dpr);
    expect(Math.abs(after.y - anchor.y)).toBeLessThanOrEqual(0.5 / viewport.dpr);
  });

  it("stays within the zoom limits", () => {
    const anchor = { x: 300, y: 200 };
    expect(zoomCamera(viewport, DEFAULT_CAMERA, 1000, anchor).zoom).toBe(MAX_ZOOM);
    expect(zoomCamera(viewport, DEFAULT_CAMERA, 0.0001, anchor).zoom).toBe(MIN_ZOOM);
  });
});

describe("panCamera", () => {
  it("never carries the world out of the canvas", () => {
    const panned = panCamera(viewport, DEFAULT_CAMERA, 1e6, -1e6);
    const view = computeView(viewport, panned);
    const worldWidth = viewport.world.width * view.scale;
    const worldHeight = viewport.world.height * view.scale;
    expect(view.left).toBeLessThan(viewport.size.width);
    expect(view.left + worldWidth).toBeGreaterThan(0);
    expect(view.top + worldHeight).toBeGreaterThan(0);
    expect(view.top).toBeLessThan(viewport.size.height);
  });

  it("pulls a saved camera that no longer fits a smaller window back in", () => {
    const small: Viewport = { ...viewport, size: { width: 150, height: 100 } };
    const saved = { x: 900, y: 0, zoom: 1 };
    const view = computeView(small, clampCamera(small, saved));
    expect(view.left).toBeLessThan(small.size.width);
  });
});
