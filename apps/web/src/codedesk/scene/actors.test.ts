import { DEFAULT_LOOK } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { buildFloor } from "../model/floor.ts";
import { LOUNGE_LAYOUT, PROJECT_LAYOUT } from "../model/layouts.ts";
import type { LoungeRoom, ProjectRoom } from "../model/office.ts";
import type { CharacterState } from "../model/presence.ts";
import {
  WALK_SPEED,
  endTrip,
  isAway,
  startTrip,
  stepActors,
  syncActors,
  type Actor,
} from "./actors.ts";

const room = (seats: readonly number[], state: CharacterState = "working"): ProjectRoom => ({
  kind: "project",
  key: "env:app",
  layout: PROJECT_LAYOUT,
  slot: { x: 0, y: 0 },
  lightsOn: true,
  label: "App",
  pinned: false,
  ambiance: "office",
  overflow: 0,
  characters: seats.map((seat, index) => ({
    key: `env:t${index}`,
    projectKey: "env:app",
    title: `Thread ${index}`,
    state,
    seat,
    look: DEFAULT_LOOK,
  })),
});

/** The lounge, with the project room's thread `env:t0` resting there on seat 3 or not. */
const loungeRoom = (withT0: boolean): LoungeRoom => ({
  kind: "lounge",
  key: "lounge",
  layout: LOUNGE_LAYOUT,
  slot: { x: 0, y: 0 },
  lightsOn: true,
  overflow: 0,
  characters: withT0
    ? [
        {
          key: "env:t0",
          projectKey: "env:app",
          title: "Thread 0",
          state: "resting",
          seat: 3,
          look: DEFAULT_LOOK,
        },
      ]
    : [],
});

const floor = buildFloor(PROJECT_LAYOUT);
const lounge = buildFloor(LOUNGE_LAYOUT);
const SECOND = 1000;
const LONG_ENOUGH = 60 * SECOND;

const position = (actor: Actor | undefined) => actor && { x: actor.x, y: actor.y };

describe("syncActors and stepActors", () => {
  it("brings a thread appearing after the scene opened in at its room's door", () => {
    const actors = new Map<string, Actor>();
    syncActors(actors, [room([])], false, 0);
    syncActors(actors, [room([2])], true, 0);
    expect(position(actors.get("env:t0"))).toEqual(floor.door);
  });

  it("walks the newcomer no faster than the walking speed", () => {
    const actors = new Map<string, Actor>();
    syncActors(actors, [room([2])], true, 0);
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
    syncActors(actors, rooms, true, 0);
    stepActors(actors, rooms, LONG_ENOUGH, false);
    expect(position(actors.get("env:t0"))).toEqual(floor.seatPosition(2));
    expect(actors.get("env:t0")?.direction).toBe(PROJECT_LAYOUT.seats[2]?.direction);
  });

  it("seats everyone at once under reduced motion", () => {
    const actors = new Map<string, Actor>();
    const rooms = [room([1])];
    syncActors(actors, rooms, true, 0);
    stepActors(actors, rooms, 1, true);
    expect(position(actors.get("env:t0"))).toEqual(floor.seatPosition(1));
  });

  it("puts those already there when the scene opens straight on their seat", () => {
    const actors = new Map<string, Actor>();
    syncActors(actors, [room([1])], false, 0);
    expect(position(actors.get("env:t0"))).toEqual(floor.seatPosition(1));
  });

  it("drops a thread that left the scene at once when nobody walks", () => {
    const actors = new Map<string, Actor>();
    syncActors(actors, [room([1])], false, 0);
    syncActors(actors, [room([])], false, 0);
    expect(actors.has("env:t0")).toBe(false);
  });

  it("walks a thread that left the scene out through its room's door, then drops it", () => {
    const actors = new Map<string, Actor>();
    syncActors(actors, [room([1])], false, 0);
    const rooms = [room([])];
    syncActors(actors, rooms, true, 0);
    const actor = actors.get("env:t0");
    expect(actor?.path.at(-1)).toEqual(floor.door);

    stepActors(actors, rooms, LONG_ENOUGH, false);

    expect(actors.has("env:t0")).toBe(false);
  });

  it("drops a thread walking out at once under reduced motion", () => {
    const actors = new Map<string, Actor>();
    syncActors(actors, [room([1])], false, 0);
    const rooms = [room([])];
    syncActors(actors, rooms, true, 0);
    stepActors(actors, rooms, 1, true);
    expect(actors.has("env:t0")).toBe(false);
  });

  it("walks a character sent to the lounge out of its room's door, then in at the lounge's", () => {
    const actors = new Map<string, Actor>();
    syncActors(actors, [room([1]), loungeRoom(false)], false, 0);
    const before = actors.get("env:t0");
    const rooms = [room([]), loungeRoom(true)];
    syncActors(actors, rooms, true, 0);
    const actor = actors.get("env:t0");
    expect(actor).toMatchObject({ roomKey: "lounge", via: "env:app" });
    expect(position(actor)).toEqual(position(before));
    expect(actor?.path.at(-1)).toEqual(floor.door);

    stepActors(actors, rooms, LONG_ENOUGH, false);

    expect(actor?.via).toBeNull();
    expect(position(actor)).toEqual(lounge.seatPosition(3));
  });

  // A bubble pops in and sleep deepens from this time: a seated actor must note it, only on a change.
  it("notes when a seated character takes on a new state, and only then", () => {
    const actors = new Map<string, Actor>();
    syncActors(actors, [room([1], "working")], false, 0);
    syncActors(actors, [room([1], "question")], true, 5 * SECOND);
    syncActors(actors, [room([1], "question")], true, 9 * SECOND);
    expect(actors.get("env:t0")).toMatchObject({
      character: { state: "question" },
      stateSince: 5 * SECOND,
    });
  });

  it("counts those there when the scene opens as long in their state, and newcomers from now", () => {
    const actors = new Map<string, Actor>();
    syncActors(actors, [room([1], "sleeping")], false, 5 * SECOND);
    syncActors(actors, [room([1, 2], "sleeping")], true, 9 * SECOND);
    expect(actors.get("env:t0")?.stateSince).toBe(Number.NEGATIVE_INFINITY);
    expect(actors.get("env:t1")?.stateSince).toBe(9 * SECOND);
  });
});

describe("a trip to the lounge", () => {
  /** A character seated at its desk, sent off to the lounge's seat 2. */
  function onTrip() {
    const actors = new Map<string, Actor>();
    const rooms = [room([1])];
    syncActors(actors, rooms, false, 0);
    const actor = actors.get("env:t0");
    if (!actor) throw new Error("no actor");
    startTrip(actor, rooms, 2, 30 * SECOND);
    return { actors, rooms, actor };
  }

  it("walks out of its room and sits on its lounge seat", () => {
    const { actors, rooms, actor } = onTrip();
    stepActors(actors, rooms, LONG_ENOUGH, false);
    expect(isAway(actor)).toBe(true);
    expect(position(actor)).toEqual(lounge.seatPosition(2));
    expect(actor.direction).toBe(LOUNGE_LAYOUT.seats[2]?.direction);
  });

  it("walks back from the lounge to its own seat once the trip ends", () => {
    const { actors, rooms, actor } = onTrip();
    stepActors(actors, rooms, LONG_ENOUGH, false);
    endTrip(actor, rooms);
    stepActors(actors, rooms, LONG_ENOUGH, false);
    expect(actor.trip).toBeNull();
    expect(position(actor)).toEqual(floor.seatPosition(1));
  });

  it("turns back to its seat when called before it is out of its room", () => {
    const { actors, rooms, actor } = onTrip();
    stepActors(actors, rooms, 100, false);
    endTrip(actor, rooms);
    stepActors(actors, rooms, LONG_ENOUGH, false);
    expect(actor.trip).toBeNull();
    expect(position(actor)).toEqual(floor.seatPosition(1));
  });

  it("is back on its own seat at once under reduced motion", () => {
    const { actors, rooms, actor } = onTrip();
    stepActors(actors, rooms, LONG_ENOUGH, false);
    stepActors(actors, rooms, 1, true);
    expect(actor.trip).toBeNull();
    expect(position(actor)).toEqual(floor.seatPosition(1));
  });
});
