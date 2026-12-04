import { describe, expect, it } from "vite-plus/test";

import { roomGrid, wallPatch } from "../pixels.ts";
import { LIVING_FRAMES } from "./motion.fixtures.ts";
import { MotionLayer, colourMask, paintSkyLife, type Pen, type WallRect } from "./motion.ts";

const SKY = ["#000001", "#000002", "#000003"] as const;
const TOWER = "#0000aa";
const GLASS: WallRect = { wall: "left", a0: 30, a1: 60, z0: 40, z1: 80 };
const LIFE = {
  over: SKY,
  cloud: ["#cccc01", "#cccc02"],
  bird: "#cccc03",
  star: "#cccc04",
} as const;

/** Sky inside the glass and beyond it, a tower standing up into the glass's sky. */
function viewOf() {
  const grid = roomGrid();
  wallPatch(grid, "left", 10, 80, 30, 95, SKY[0]);
  wallPatch(grid, "left", GLASS.a0, GLASS.a1, GLASS.z0, GLASS.z1, SKY[1]);
  wallPatch(grid, "left", GLASS.a0, GLASS.a1, 70, GLASS.z1, SKY[2]);
  wallPatch(grid, "left", 36, 44, GLASS.z0, GLASS.z1, TOWER);
  const colours = [...SKY, TOWER];
  return { grid, layer: new MotionLayer(colourMask(grid, colours), colours) };
}

function strokesOf(frame: number) {
  const { grid, layer } = viewOf();
  const strokes: { x: number; y: number; colour: string; under: string | null }[] = [];
  const pen: Pen = {
    fillStyle: "",
    fillRect: (x, y) =>
      strokes.push({ x, y, colour: String(pen.fillStyle), under: grid.get(x, y) }),
  };
  layer.pen = pen;
  paintSkyLife(layer, GLASS, LIFE, frame, 1);
  return strokes;
}

describe("a window's sky coming to life", () => {
  it("paints only over its sky inside the glass, never over what stands in it", () => {
    const inside = new Set<string>();
    wallPatch(
      { set: (x, y) => inside.add(`${Math.floor(x)},${Math.floor(y)}`) },
      GLASS.wall,
      GLASS.a0,
      GLASS.a1,
      GLASS.z0,
      GLASS.z1,
      "",
    );
    for (const frame of LIVING_FRAMES) {
      for (const { x, y, under } of strokesOf(frame)) {
        expect(inside.has(`${x},${y}`), `${frame}: ${x},${y}`).toBe(true);
        expect(SKY as readonly (string | null)[], `${frame}: ${x},${y}`).toContain(under);
      }
    }
  });

  it("sends a bird across the glass on every trip", () => {
    const crossing = LIVING_FRAMES.filter((frame) =>
      strokesOf(frame).some(({ colour }) => colour === LIFE.bird),
    );
    expect(crossing.length).toBeGreaterThan(1);
  });
});
