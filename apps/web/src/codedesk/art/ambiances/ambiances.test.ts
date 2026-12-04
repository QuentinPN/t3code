// Derived from OpenSpace src/room/cozy/ambiance/ambiance.test.ts (MIT, see ../../NOTICE).
import { describe, expect, it } from "vite-plus/test";

import { buildFloor, TILE_UNITS, type Floor } from "../../model/floor.ts";
import {
  DESK_COUNT,
  PERSON_SPACING,
  SEATED_HEIGHT,
  feetOf,
  type Point,
} from "../../model/geometry.ts";
import type { CozyTime } from "../light.ts";
import { roomGrid, wallPatch, wallPoint } from "../pixels.ts";
import { projectLayers, type MotionMasks } from "../roomArt.ts";
import { AMBIANCES, type AmbianceDesign } from "./index.ts";
import { LIVING_FRAMES } from "./motion.fixtures.ts";
import { MotionLayer, colourMask, type Pen } from "./motion.ts";

const tileOfPoint = ({ x, y }: Point) => ({ x: Math.floor(x), y: Math.floor(y) });

const walksFrom = (floor: Floor, from: Point, path: readonly Point[]) => {
  const tiles = [from, ...path].map(tileOfPoint);
  return tiles.every((tile, index) => {
    const previous = tiles[index - 1];
    const step =
      previous === undefined ||
      (Math.abs(tile.x - previous.x) <= 1 && Math.abs(tile.y - previous.y) <= 1);
    return step && floor.isFreeTile(tile.x, tile.y);
  });
};

const designs = Object.values(AMBIANCES).map((design) => [design.id, design] as const);

describe.each(designs)("the %s ambiance", (_, design) => {
  const { layout } = design;

  it("gives a project room its full count of desks, one seat each", () => {
    expect(layout.desks).toHaveLength(DESK_COUNT);
    expect(layout.seats).toHaveLength(DESK_COUNT);
  });

  it("reaches every seat from the door through no furniture", () => {
    const floor = buildFloor(layout);
    layout.seats.forEach((_, seat) => {
      const path = floor.pathToSeat(floor.inside, seat);
      expect(path.at(-1)).toEqual(floor.seatPosition(seat));
      expect(walksFrom(floor, floor.inside, path.slice(0, -1)), `seat ${seat}`).toBe(true);
    });
  });

  it("keeps its doorway clear", () => {
    const floor = buildFloor(layout);
    const door = layout.door;
    expect(door).not.toBeNull();
    if (!door) return;
    for (
      let y = Math.floor(door.a0 / TILE_UNITS);
      y <= Math.floor((door.a1 - 1) / TILE_UNITS);
      y++
    ) {
      expect(floor.isFreeTile(0, y), `doorway (0, ${y})`).toBe(true);
    }
  });

  it("draws its door where people come in", () => {
    const door = layout.door;
    expect(door).not.toBeNull();
    if (!door) return;
    const grid = roomGrid();
    design.paintDoor(grid);
    const [x, y] = wallPoint("left", (door.a0 + door.a1) / 2, door.height / 2);
    expect(grid.get(Math.round(x), Math.round(y))).not.toBeNull();
  });

  it("seats nobody where their head would hide another's", () => {
    const feet = [...layout.seats, ...layout.spots].map(feetOf);
    feet.forEach((a, index) => {
      for (const b of feet.slice(index + 1)) {
        const apart = Math.abs(a.x - b.x) >= PERSON_SPACING || Math.abs(a.y - b.y) >= SEATED_HEIGHT;
        expect(apart, `${JSON.stringify(a)} and ${JSON.stringify(b)}`).toBe(true);
      }
    });
  });
});

interface Stroke {
  readonly layer: string;
  readonly x: number;
  readonly y: number;
  readonly colour: string;
}

const SCENES = (["day", "dusk", "night"] as const).flatMap((time: CozyTime) =>
  [true, false].map((lit) => ({ time, lit })),
);

const projections = new WeakMap<AmbianceDesign, ReturnType<typeof projectScenes>>();
const projectScenes = (design: AmbianceDesign) =>
  SCENES.map((scene) => ({ ...scene, layers: projectLayers(design, scene.lit, scene.time) }));
/** Projecting a room's art costs far more than painting a frame of it: once per scene is enough. */
function projected(design: AmbianceDesign) {
  const known = projections.get(design) ?? projectScenes(design);
  projections.set(design, known);
  return known;
}

/** What a room's motion paints over its art at `frame`, through the layers its art gives it. */
function painted(
  design: AmbianceDesign,
  { time, lit, layers }: ReturnType<typeof projected>[number],
  frame: number,
  masksOf: (layers: ReturnType<typeof projectLayers>) => MotionMasks = (layers) => layers.masks,
) {
  const strokes: Stroke[] = [];
  const motionLayers = Object.fromEntries(
    Object.entries(masksOf(layers)).map(([name, { mask, colours }]) => {
      const layer = new MotionLayer(mask, colours);
      const pen: Pen = {
        fillStyle: "",
        fillRect: (x, y) => strokes.push({ layer: name, x, y, colour: String(pen.fillStyle) }),
      };
      layer.pen = pen;
      return [name, layer];
    }),
  );
  design.motion?.paint(motionLayers, frame, { time, lit });
  return { strokes, light: layers.light };
}

const moving = designs.filter(([, design]) => design.motion);

describe.each(designs)("the view through the %s window", (_, design) => {
  it("lives at every hour, lights on or off", () => {
    expect(design.glass, "its window's glass").toBeDefined();
    for (const scene of projected(design)) {
      const views = new Set(
        LIVING_FRAMES.map((frame) =>
          JSON.stringify(
            painted(design, scene, frame).strokes.filter(({ layer }) => layer === "view"),
          ),
        ),
      );
      expect(views.size, `${scene.time} ${scene.lit}`).toBeGreaterThan(1);
    }
  });
});

describe.each(moving)("what moves in the %s ambiance", (_, design) => {
  it("draws the same pixels for the same frame, and something else a moment later", () => {
    const scenes = projected(design);
    for (const scene of scenes) {
      expect(painted(design, scene, 37).strokes).toEqual(painted(design, scene, 37).strokes);
    }
    const moves = scenes.some((scene) =>
      [5, 23, 61].some(
        (frame) =>
          JSON.stringify(painted(design, scene, 0).strokes) !==
          JSON.stringify(painted(design, scene, frame).strokes),
      ),
    );
    expect(moves, "its layers find their colours in its art").toBe(true);
  });

  it("paints only what the light leaves as it is, or something see-through", () => {
    for (const scene of projected(design)) {
      for (const frame of [0, 9, 40]) {
        const { strokes, light } = painted(design, scene, frame);
        for (const { x, y, colour } of strokes) {
          if (colour.startsWith("rgba") || !light) continue;
          expect(light(colour, x, y), `${scene.time} ${scene.lit}: ${colour} at ${x},${y}`).toBe(
            colour,
          );
        }
      }
    }
  });

  it("moves its view inside its window only", () => {
    const { glass, light } = design;
    const sky = light.sky ?? [];
    if (!glass) return;
    const inside = new Set<string>();
    wallPatch(
      { set: (x, y) => inside.add(`${Math.floor(x)},${Math.floor(y)}`) },
      glass.wall,
      glass.a0,
      glass.a1,
      glass.z0,
      glass.z1,
      "",
    );
    for (const scene of projected(design)) {
      for (const frame of [0, 6, 37, 113, 245]) {
        const { strokes } = painted(design, scene, frame, (layers) => ({
          ...layers.masks,
          view: { mask: colourMask(layers.back, sky), colours: sky },
        }));
        for (const { x, y, layer } of strokes) {
          if (layer === "view") expect(inside.has(`${x},${y}`), `${x},${y}`).toBe(true);
        }
      }
    }
  });
});
