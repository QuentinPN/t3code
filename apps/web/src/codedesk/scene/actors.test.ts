import { DEFAULT_LOOK } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { buildFloor } from "../model/floor.ts";
import { PROJECT_LAYOUT } from "../model/layouts.ts";
import type { ProjectRoom } from "../model/office.ts";
import { WALK_SPEED, stepActors, syncActors, type Actor } from "./actors.ts";

const room = (seats: readonly number[]): ProjectRoom => ({
  kind: "project",
  key: "env:app",
  layout: PROJECT_LAYOUT,
  slot: { x: 0, y: 0 },
  lightsOn: true,
  label: "App",
  pinned: false,
  overflow: 0,
  characters: seats.map((seat, index) => ({
    key: `env:t${index}`,
    projectKey: "env:app",
    title: `Thread ${index}`,
    state: "working",
    seat,
    look: DEFAULT_LOOK,
  })),
});

const floor = buildFloor(PROJECT_LAYOUT);
const SECOND = 1000;
const LONG_ENOUGH = 60 * SECOND;

const position = (actor: Actor | undefined) => actor && { x: actor.x, y: actor.y };

describe("syncActors and stepActors", () => {
  it("brings a thread appearing after the scene opened in at its room's door", () => {
    const actors = new Map<string, Actor>();
    syncActors(actors, [room([])], false);
    syncActors(actors, [room([2])], true);
    expect(position(actors.get("env:t0"))).toEqual(floor.door);
  });

  it("walks the newcomer no faster than the walking speed", () => {
    const actors = new Map<string, Actor>();
    syncActors(actors, [room([2])], true);
    const rooms = [room([2])];
    stepActors(actors, rooms, SECOND, false);
    const actor = actors.get("env:t0");
    const walked = actor ? Math.hypot(actor.x - floor.door.x, actor.y - floor.door.y) : 0;
    expect(walked).toBeGreaterThan(0);
    expect(walked).toBeLessThanOrEqual(WALK_SPEED);
  });

  it("seats the newcomer on its seat once its walk is over", () => {
    const actors = new Map<string, Actor>();
    const rooms = [room([2])];
    syncActors(actors, rooms, true);
    stepActors(actors, rooms, LONG_ENOUGH, false);
    expect(position(actors.get("env:t0"))).toEqual(floor.seatPosition(2));
    expect(actors.get("env:t0")?.direction).toBe(PROJECT_LAYOUT.seats[2]?.direction);
  });

  it("keeps the loop running while someone walks and lets it stop once all are seated", () => {
    const actors = new Map<string, Actor>();
    const rooms = [room([0, 3])];
    syncActors(actors, rooms, true);
    expect(stepActors(actors, rooms, 100, false)).toBe(true);
    expect(stepActors(actors, rooms, LONG_ENOUGH, false)).toBe(false);
  });

  it("seats everyone at once under reduced motion", () => {
    const actors = new Map<string, Actor>();
    const rooms = [room([1])];
    syncActors(actors, rooms, true);
    expect(stepActors(actors, rooms, 1, true)).toBe(false);
    expect(position(actors.get("env:t0"))).toEqual(floor.seatPosition(1));
  });

  it("puts those already there when the scene opens straight on their seat", () => {
    const actors = new Map<string, Actor>();
    syncActors(actors, [room([1])], false);
    expect(position(actors.get("env:t0"))).toEqual(floor.seatPosition(1));
    expect(stepActors(actors, [room([1])], 1, false)).toBe(false);
  });

  it("drops a thread that left the scene", () => {
    const actors = new Map<string, Actor>();
    syncActors(actors, [room([1])], false);
    syncActors(actors, [room([])], true);
    expect(actors.has("env:t0")).toBe(false);
  });
});
