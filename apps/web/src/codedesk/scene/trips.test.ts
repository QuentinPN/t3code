import { DEFAULT_LOOK } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { buildFloor } from "../model/floor.ts";
import { LOUNGE_LAYOUT, PROJECT_LAYOUT } from "../model/layouts.ts";
import type { Character, LoungeRoom, ProjectRoom, Room } from "../model/office.ts";
import type { CharacterState } from "../model/presence.ts";
import { isAway, stepActors, syncActors, type Actor } from "./actors.ts";
import { planTrips } from "./trips.ts";

const FRAME = 1000 / 12;
const HOUR = 3_600_000;

const character = (key: string, state: CharacterState, seat: number): Character => ({
  key,
  projectKey: "env:app",
  title: key,
  state,
  seat,
  look: DEFAULT_LOOK,
});

const project = (key: string, states: readonly CharacterState[]): ProjectRoom => ({
  kind: "project",
  key,
  layout: PROJECT_LAYOUT,
  slot: { x: 0, y: 0 },
  lightsOn: true,
  label: key,
  pinned: false,
  ambiance: "office",
  overflow: 0,
  characters: states.map((state, seat) => character(`${key}:t${seat}`, state, seat)),
});

const lounge = (restingSeats: readonly number[] = []): LoungeRoom => ({
  kind: "lounge",
  key: "lounge",
  layout: LOUNGE_LAYOUT,
  slot: { x: 0, y: 0 },
  lightsOn: restingSeats.length > 0,
  overflow: 0,
  characters: restingSeats.map((seat) => character(`rest:${seat}`, "resting", seat)),
});

const IDLE = ["idle", "idle", "idle", "idle"] as const;

/** Runs the scene frame by frame for up to `forMs`, calling `each` after every frame until it returns true. */
function run(
  rooms: readonly Room[],
  forMs: number,
  each: (actors: ReadonlyMap<string, Actor>) => boolean | void,
  shownKey: string | null = null,
  actors = new Map<string, Actor>(),
) {
  if (actors.size === 0) syncActors(actors, rooms, false, 0);
  for (let time = FRAME; time <= forMs; time += FRAME) {
    planTrips(actors, rooms, time, FRAME, shownKey);
    stepActors(actors, rooms, FRAME, false);
    if (each(actors)) break;
  }
  return actors;
}

const awayKeys = (actors: ReadonlyMap<string, Actor>) =>
  [...actors.values()].filter(isAway).map(({ key }) => key);

describe("planTrips", () => {
  it("sends idle characters to the lounge now and then, never more than two at once", () => {
    const rooms = [project("env:a", IDLE), project("env:b", IDLE), lounge()];
    const visited = new Set<string>();
    let most = 0;
    run(rooms, HOUR, (actors) => {
      let travelling = 0;
      for (const actor of actors.values()) if (actor.trip) travelling++;
      most = Math.max(most, travelling);
      for (const key of awayKeys(actors)) visited.add(key);
    });
    expect(most).toBeLessThanOrEqual(2);
    expect(visited.size).toBeGreaterThan(2);
  });

  it("sends a visitor straight back to its desk once its thread starts working", () => {
    const idle = [project("env:a", IDLE), lounge()];
    let away: string | undefined;
    const actors = run(idle, HOUR, (current) => (away = awayKeys(current)[0]) !== undefined);
    const seat = Number(away?.split(":t")[1]);
    const working = [
      project(
        "env:a",
        IDLE.map((state, index) => (index === seat ? "working" : state)),
      ),
      lounge(),
    ];
    run(working, 60_000, () => {}, null, actors);
    const actor = away === undefined ? undefined : actors.get(away);
    expect(actor?.trip).toBeNull();
    expect(actor && { x: actor.x, y: actor.y }).toEqual(
      buildFloor(PROJECT_LAYOUT).seatPosition(seat),
    );
  });

  it("keeps the thread open in the panel at its desk", () => {
    const rooms = [project("env:a", ["idle"]), lounge()];
    let travelled = false;
    run(
      rooms,
      HOUR,
      (actors) => {
        travelled ||= actors.get("env:a:t0")?.trip !== null;
      },
      "env:a:t0",
    );
    expect(travelled).toBe(false);
  });

  it("sits visitors only on a lounge seat no resting thread takes", () => {
    const free = 5;
    const resting = LOUNGE_LAYOUT.seats.map((_, seat) => seat).filter((seat) => seat !== free);
    const rooms = [project("env:a", IDLE), lounge(resting)];
    const seats = new Set<number>();
    run(rooms, HOUR, (actors) => {
      for (const actor of actors.values()) if (actor.trip) seats.add(actor.trip.loungeSeat);
    });
    expect(seats).toEqual(new Set([free]));
  });
});
