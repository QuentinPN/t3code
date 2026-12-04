import { describe, expect, it } from "vite-plus/test";

import { HOME_LAYOUT } from "../model/layouts.ts";
import { petGrounds } from "../model/pet.ts";

const HOME = { layout: HOME_LAYOUT };
import { buildFloor } from "../model/floor.ts";
import type { Point } from "../model/geometry.ts";
import { cuddlePet, lineSaid, petIn, petLift, stepPet, type PetActor } from "./pet.ts";

const FRAME_MS = 100;
const LINES = 4;

/** Steps the pet frame by frame from `from` until `done`, at most a minute; returns the time. */
function stepUntil(pet: PetActor, from: number, done: () => boolean, reducedMotion = false) {
  let time = from;
  while (!done() && time < from + 60_000) {
    time += FRAME_MS;
    stepPet(pet, FRAME_MS, time, reducedMotion, LINES);
  }
  return time;
}

describe("the pet in the scene", () => {
  it("wakes on its bed, walks its errand and rests where it led", () => {
    const pet = petIn(null, HOME, 0);
    const { bed } = petGrounds(HOME_LAYOUT);
    expect([pet.x, pet.y, pet.activity]).toEqual([bed.x, bed.y, "sleep"]);

    const time = stepUntil(pet, 0, () => pet.activity === "walk");
    const end = pet.path.at(-1);
    stepUntil(pet, time, () => pet.activity !== "walk");

    expect(pet.activity).toBe(pet.planned);
    expect({ x: pet.x, y: pet.y }).toEqual(end);
  });

  it("stops walking to enjoy a cuddle, its hearts rising", () => {
    const pet = petIn(null, HOME, 0);
    const time = stepUntil(pet, 0, () => pet.activity === "walk" && pet.path.length > 1);
    const at = { x: pet.x, y: pet.y };

    cuddlePet(pet, time, LINES);
    stepPet(pet, FRAME_MS, time + FRAME_MS, false, LINES);

    expect(pet.activity).toBe("sit");
    expect({ x: pet.x, y: pet.y }).toEqual(at);
    expect(pet.hearts.length).toBeGreaterThan(0);
    expect(pet.until).toBeGreaterThanOrEqual(time + 4000);
  });

  it("rests where it is with reduced motion", () => {
    const pet = petIn(null, HOME, 0);
    const time = stepUntil(pet, 0, () => pet.activity === "walk" && pet.path.length > 1);
    const at = { x: pet.x, y: pet.y };

    stepUntil(pet, time, () => false, true);

    expect({ x: pet.x, y: pet.y }).toEqual(at);
    expect(pet.activity).toBe("sleep");
  });

  it("climbs down off its bed and back onto it to sleep, through no other furniture", () => {
    const home = { layout: HOME_LAYOUT, petBed: { u: 20, v: 90, z: 14 } };
    const floor = buildFloor(HOME_LAYOUT);
    const onFloor = ({ x, y }: Point) => floor.isFreeTile(Math.floor(x), Math.floor(y));
    const pet = petIn(null, home, 0);
    expect(petLift(pet)).toBe(14);

    const ways: Point[][] = [];
    for (let time = FRAME_MS; time < 1_800_000; time += FRAME_MS) {
      const walking = pet.activity === "walk";
      stepPet(pet, FRAME_MS, time, false, LINES);
      if (!walking && pet.activity === "walk") ways.push([...pet.path]);
      if (walking && pet.activity === "sleep") break;
    }
    const down = ways[0]?.[0];
    const toBed = ways.at(-1) ?? [];

    expect(ways.length).toBeGreaterThan(0);
    expect(down && onFloor(down)).toBe(true);
    expect(toBed.slice(0, -1).every(onFloor)).toBe(true);
    expect(petLift(pet)).toBe(14);
  });

  it("says something when cuddled, for 1.8 s, never the same line twice in a row", () => {
    const pet = petIn(null, HOME, 0);
    const said = [0, 2000, 4000, 6000].map((time) => {
      cuddlePet(pet, time, LINES, () => 0);
      return lineSaid(pet, time + 1799);
    });

    expect(said).toEqual([0, 1, 0, 1]);
    expect(lineSaid(pet, 6000 + 1800)).toBeNull();
  });

  it("speaks by itself while awake, 9 s after coming in at the soonest, then 18 s apart at least", () => {
    const pet = petIn(null, HOME, 0);
    const spoke: number[] = [];
    for (let time = FRAME_MS; time < 120_000; time += FRAME_MS) {
      const before = { speakUntil: pet.speakUntil, activity: pet.activity };
      stepPet(pet, FRAME_MS, time, false, LINES);
      if (pet.speakUntil !== before.speakUntil) {
        expect(before.activity).not.toBe("sleep");
        spoke.push(time);
      }
    }

    expect(spoke[0]).toBeGreaterThanOrEqual(9000);
    expect(spoke.length).toBeGreaterThan(1);
    for (const [index, time] of spoke.slice(1).entries()) {
      expect(time - (spoke[index] ?? 0)).toBeGreaterThanOrEqual(18_000);
    }
  });

  it("keeps quiet by itself with reduced motion, yet answers a cuddle", () => {
    const pet = petIn(null, HOME, 0);
    const time = stepUntil(pet, 0, () => pet.activity !== "sleep");
    stepUntil(pet, time, () => false, true);

    expect(pet.line).toBeNull();
    cuddlePet(pet, 70_000, LINES);
    expect(lineSaid(pet, 70_000)).not.toBeNull();
  });
});
