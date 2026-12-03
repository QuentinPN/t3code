// Derived from OpenSpace src/room/room.test.ts (its cozy home cases) (MIT, see ../../NOTICE).
import { describe, expect, it } from "vite-plus/test";

import { buildFloor, TILE_UNITS } from "../../model/floor.ts";
import type { Point } from "../../model/geometry.ts";
import { strangerLook } from "../../model/look.ts";
import type { Character, ProjectRoom } from "../../model/office.ts";
import type { CharacterState } from "../../model/presence.ts";
import { petGrounds } from "../../model/pet.ts";
import { MotionLayer, colourMask, type Pen } from "../ambiances/motion.ts";
import {
  SKY_GLOW,
  homeLightAt,
  lightingOf,
  outsideAt,
  showOutside,
  type CozyTime,
} from "../light.ts";
import { roomGrid } from "../pixels.ts";
import { HOMES, callOf, homeMotion } from "./index.ts";
import type { HomeDesign } from "./kit.ts";

const TIMES = ["day", "dusk", "night"] as const;
const designs = Object.values(HOMES).map((design) => [design.id, design] as const);

const painted = (design: HomeDesign) => {
  const grid = roomGrid();
  design.paint(grid);
  return grid;
};

const lightAt = (design: HomeDesign, time: CozyTime) =>
  lightingOf(
    homeLightAt(design.lighting, design.outside.mood, time),
    new Set([...design.glow, ...SKY_GLOW]),
  );

const tileOfPoint = ({ x, y }: Point) => ({ x: Math.floor(x), y: Math.floor(y) });

describe.each(designs)("the %s home", (_, design) => {
  const { layout } = design;
  const [desk, ...others] = layout.spots;

  it("seats the user at its desk, the call's screen in front of them", () => {
    expect(desk).toBeDefined();
    if (!desk) return;
    const { screen } = design.call;
    expect(design.screens).toContain(screen);
    expect(screen.v).toBeLessThan(desk.v);
    expect(Math.abs((screen.ua + screen.ub) / 2 - desk.u)).toBeLessThan(screen.ub - screen.ua);
    expect(design.call.ua).toBeGreaterThanOrEqual(screen.ua);
    expect(design.call.ua).toBeLessThan(screen.ub);
  });

  it("reaches every other place to sit from the desk through no furniture", () => {
    if (!desk) return;
    const floor = buildFloor(layout);
    const start = { x: desk.u / TILE_UNITS, y: desk.v / TILE_UNITS };
    for (const spot of others) {
      const path = floor.route(start, { x: spot.u / TILE_UNITS, y: spot.v / TILE_UNITS });
      const free = path.map(tileOfPoint).every(({ x, y }) => floor.isFreeTile(x, y));
      expect(free, JSON.stringify(spot)).toBe(true);
    }
  });

  it("puts the pet's bed beside a tile the pet walks to from the user", () => {
    const { bed, bedside } = petGrounds(layout, design.petBed);
    expect(Math.hypot(bed.x - bedside.x, bed.y - bedside.y)).toBeLessThanOrEqual(2.5);
  });

  it("is darker at night than by day", () => {
    const brightness = (time: CozyTime) =>
      homeLightAt(design.lighting, design.outside.mood, time).ambient.reduce((a, b) => a + b);
    expect(brightness("night")).toBeLessThan(brightness("dusk"));
    expect(brightness("dusk")).toBeLessThan(brightness("day"));
  });

  it("shows the sky of the hour through its window", () => {
    for (const time of TIMES) {
      if (time === design.outside.mood) continue;
      const grid = painted(design);
      showOutside(grid, outsideAt(design.outside, time));
      const left = new Set(grid.cells);
      expect(
        design.outside.sky.filter((colour) => left.has(colour)),
        time,
      ).toEqual([]);
    }
  });
});

interface Stroke {
  readonly x: number;
  readonly y: number;
  readonly colour: string;
}

const recorder = (strokes: Stroke[]): Pen => {
  const pen: Pen = {
    fillStyle: "",
    fillRect: (x, y) => strokes.push({ x, y, colour: String(pen.fillStyle) }),
  };
  return pen;
};

/** What a home's motion paints at `time` (ms), through the layers its art gives it. */
function frameOf(design: HomeDesign, time: number, reducedMotion: boolean) {
  const strokes: Stroke[] = [];
  const paint = homeMotion(design, painted(design), lightAt(design, "night"), "night");
  paint(recorder(strokes), time, reducedMotion, { looks: [], speaking: 0 });
  return strokes;
}

describe.each(designs)("what moves in the %s home", (_, design) => {
  it("draws the same pixels for the same moment, and something else a moment later", () => {
    expect(frameOf(design, 2500, false)).toEqual(frameOf(design, 2500, false));
    expect(frameOf(design, 2500, false)).not.toEqual(frameOf(design, 4100, false));
  });

  it("stands still under reduced motion", () => {
    expect(frameOf(design, 2500, true)).toEqual(frameOf(design, 61_000, true));
  });

  it("paints on its art only what the light leaves as it is, or something see-through", () => {
    const motion = design.motion;
    if (!motion) return;
    const back = painted(design);
    for (const time of TIMES) {
      const light = lightAt(design, time);
      const strokes: Stroke[] = [];
      const pen = recorder(strokes);
      const layers = Object.fromEntries(
        Object.entries(motion.masks).map(([name, colours]) => {
          const layer = new MotionLayer(colourMask(back, colours), colours);
          layer.pen = pen;
          return [name, layer];
        }),
      );
      for (const frame of [0, 9, 40, 113]) motion.paint(layers, { set() {} }, frame, time);
      for (const { x, y, colour } of strokes) {
        if (!colour.startsWith("#")) continue;
        expect(light(colour, x, y), `${time}: ${colour} at ${x},${y}`).toBe(colour);
      }
    }
  });
});

const seated = (key: string, state: CharacterState): Character => ({
  key,
  projectKey: "project",
  title: key,
  state,
  seat: 0,
  look: strangerLook(key),
});

const projectWith = (characters: readonly Character[]): ProjectRoom => ({
  kind: "project",
  key: "project",
  layout: HOMES.studio.layout,
  slot: { x: 0, y: 0 },
  lightsOn: true,
  label: "project",
  pinned: false,
  ambiance: "office",
  characters,
  overflow: 0,
});

describe("the team's video call", () => {
  it("shows those at work first, as many as it has tiles, the ones at work speaking", () => {
    const waits = seated("waits", "idle");
    const works = seated("works", "working");
    const also = seated("also", "working");
    const rooms = [projectWith([waits, works]), projectWith([also])];
    expect(callOf(rooms, 2)).toEqual({ looks: [works.look, also.look], speaking: 2 });
    expect(callOf(rooms, 4)).toEqual({ looks: [works.look, also.look, waits.look], speaking: 2 });
  });
});
