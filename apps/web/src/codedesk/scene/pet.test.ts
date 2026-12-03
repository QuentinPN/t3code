import { describe, expect, it } from "vite-plus/test";

import { HOME_LAYOUT } from "../model/layouts.ts";
import { petGrounds } from "../model/pet.ts";

const HOME = { layout: HOME_LAYOUT };
import { buildFloor } from "../model/floor.ts";
import type { Point } from "../model/geometry.ts";
import { cuddlePet, petIn, petLift, stepPet, type PetActor } from "./pet.ts";

const FRAME_MS = 100;

/** Steps the pet frame by frame from `from` until `done`, at most a minute; returns the time. */
function stepUntil(pet: PetActor, from: number, done: () => boolean, reducedMotion = false) {
  let time = from;
  while (!done() && time < from + 60_000) {
    time += FRAME_MS;
    stepPet(pet, FRAME_MS, time, reducedMotion);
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

    cuddlePet(pet, time);
    stepPet(pet, FRAME_MS, time + FRAME_MS, false);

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
      stepPet(pet, FRAME_MS, time, false);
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
});
