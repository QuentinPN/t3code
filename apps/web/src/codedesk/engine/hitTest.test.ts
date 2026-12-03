import { expect, it } from "vite-plus/test";

import { hitTest, type HitBox } from "./hitTest";

const desk: HitBox = { id: "desk", x: 0, y: 0, w: 40, h: 20, z: 1 };
const lamp: HitBox = { id: "lamp", x: 30, y: 5, w: 10, h: 10, z: 2 };

it("returns the highest z among overlapping boxes, whatever the list order", () => {
  expect(hitTest([desk, lamp], { x: 35, y: 10 })?.id).toBe("lamp");
  expect(hitTest([lamp, desk], { x: 35, y: 10 })?.id).toBe("lamp");
});

it("falls through to the box below where the top one is not", () => {
  expect(hitTest([desk, lamp], { x: 5, y: 10 })?.id).toBe("desk");
});

it("misses outside every box, treating the far edge as outside", () => {
  expect(hitTest([desk, lamp], { x: 41, y: 10 })).toBeNull();
  expect(hitTest([desk], { x: 40, y: 10 })).toBeNull();
  expect(hitTest([], { x: 0, y: 0 })).toBeNull();
});

it("lets a point through a box whose shape it misses, to the box under it", () => {
  const ring: HitBox = { ...lamp, contains: (point) => point.x < 32 };
  expect(hitTest([desk, ring], { x: 31, y: 10 })?.id).toBe("lamp");
  expect(hitTest([desk, ring], { x: 35, y: 10 })?.id).toBe("desk");
});
