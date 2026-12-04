import { expect, it } from "vite-plus/test";

import { placementAt, scaledPlacement } from "./toolbarLayout.ts";

const AREA = { width: 1000, height: 600 };
const BOX = { width: 200, height: 40 };

it.each([
  { case: "inside", left: 400, top: 280, scale: 1, expected: { x: 0.5, y: 0.5, scale: 1 } },
  { case: "past the top-left", left: -50, top: -10, scale: 1, expected: { x: 0, y: 0, scale: 1 } },
  {
    case: "past the bottom-right",
    left: 950,
    top: 590,
    scale: 1,
    expected: { x: 1, y: 1, scale: 1 },
  },
  { case: "scaled too far", left: 0, top: 0, scale: 3, expected: { x: 0, y: 0, scale: 1.5 } },
])("keeps a block placed $case inside the scene", ({ left, top, scale, expected }) => {
  expect(placementAt(left, top, BOX, AREA, scale)).toEqual(expected);
});

it("pins a block wider than the scene to its left edge", () => {
  expect(placementAt(30, 0, { width: 1200, height: 40 }, AREA, 1).x).toBe(0);
});

it("stops growing a block at its largest scale without moving it", () => {
  const atMax = scaledPlacement(400, 280, BOX, AREA, 1, 1.5);

  expect(scaledPlacement(400, 280, BOX, AREA, 1, 1.55)).toEqual(atMax);
  expect(atMax.scale).toBe(1.5);
});

it("grows a block no wider than the scene", () => {
  expect(scaledPlacement(0, 0, { width: 800, height: 40 }, AREA, 1, 1.5).scale).toBe(1.25);
});
