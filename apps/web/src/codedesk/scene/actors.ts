// Where each character is, as the scene animates it: walking in and out through the rooms' doors,
// seated, or on a trip to the lounge and back. Those there when the scene opens sit at once.
// Mutated in place by the frame loop.
import { buildFloor, type Floor } from "../model/floor.ts";
import type { Direction, Point } from "../model/geometry.ts";
import { LOUNGE_LAYOUT, type RoomLayout } from "../model/layouts.ts";
import type { Character, Room } from "../model/office.ts";

/** Tiles walked per second: OpenSpace's walking speed. */
export const WALK_SPEED = 4.2;

/**
 * A visit to the lounge: walking "out" to its room's door, "in" from the lounge's door to a seat
 * there, staying a while, then "back" to the lounge's door, from where it walks in to its own seat.
 */
export interface Trip {
  stage: "out" | "in" | "stay" | "back";
  readonly loungeSeat: number;
  /** How long it still sits in the lounge once there. */
  stayMs: number;
}

export interface Actor extends Walker {
  readonly key: string;
  /** Its own room and seat, which a trip leaves for a while. */
  roomKey: string;
  seat: number;
  trip: Trip | null;
  /** Its character as last synced: what is drawn while it walks out, gone from the office. */
  character: Character;
  /** The time it took on its state, on the frames' clock. */
  stateSince: number;
  /** Gone from the office: walking out of `roomKey` through its door, then dropped. */
  leaving: boolean;
  /** Moved from this room to `roomKey`: walking out of it first. */
  via: string | null;
}

const floors = new WeakMap<RoomLayout, Floor>();

export function floorOf(layout: RoomLayout): Floor {
  let floor = floors.get(layout);
  if (!floor) {
    floor = buildFloor(layout);
    floors.set(layout, floor);
  }
  return floor;
}

export const isWalking = (actor: Actor) => actor.path.length > 0;

/** In the lounge, out of its own room. */
export const isAway = (actor: Actor) => actor.trip !== null && actor.trip.stage !== "out";

/** The room it stands in, but for the lounge while away. */
const standsIn = (actor: Actor) => (isAway(actor) ? null : (actor.via ?? actor.roomKey));

function ownFloor(actor: Actor, rooms: readonly Room[]): Floor | null {
  const room = rooms.find(({ key }) => key === actor.roomKey);
  return room ? floorOf(room.layout) : null;
}

/** The way a walker heading by (dx, dy) tiles faces on screen. */
export function directionOf(dx: number, dy: number): Direction {
  const across = dx - dy;
  const down = dx + dy;
  if (down < -0.15) return across < 0 ? "up-left" : "up-right";
  return across < 0 ? "down-left" : "down-right";
}

/**
 * Brings `actors` in line with the rooms' characters: newcomers come in at their room's door, the
 * moved walk to their new seat (out of their old room first), the gone walk out. Without `walk`
 * everyone is put straight on their seat and the gone leave at once. States change at `time`.
 */
export function syncActors(
  actors: Map<string, Actor>,
  rooms: readonly Room[],
  walk: boolean,
  time: number,
) {
  const present = new Set<string>();
  const roomByKey = new Map(rooms.map((room) => [room.key, room]));
  for (const room of rooms) {
    if (room.kind === "home") continue;
    const floor = floorOf(room.layout);
    for (const character of room.characters) {
      present.add(character.key);
      const seatAt = floor.seatPosition(character.seat);
      const actor = actors.get(character.key);
      // Those already there when the scene opens have been in their state for long.
      const stateSince =
        actor === undefined
          ? walk
            ? time
            : Number.NEGATIVE_INFINITY
          : actor.character.state === character.state
            ? actor.stateSince
            : time;
      if (actor && !actor.leaving && actor.roomKey === room.key && actor.seat === character.seat) {
        actor.character = character;
        actor.stateSince = stateSince;
        continue;
      }
      const at = actor ? standsIn(actor) : null;
      const left = at === null || at === room.key ? undefined : roomByKey.get(at);
      const here = actor && { x: actor.x, y: actor.y };
      const from = !walk ? seatAt : here && (at === room.key || left) ? here : floor.door;
      const path = !walk
        ? []
        : at === room.key && here
          ? [...floor.route(here, seatAt), seatAt]
          : left && here
            ? floorOf(left.layout).pathToDoor(here)
            : floor.pathToSeat(floor.door, character.seat);
      actors.set(character.key, {
        key: character.key,
        roomKey: room.key,
        seat: character.seat,
        path,
        x: from.x,
        y: from.y,
        direction: room.layout.seats[character.seat]?.direction ?? "down-right",
        walked: 0,
        trip: null,
        character,
        stateSince,
        leaving: false,
        via: walk && left ? left.key : null,
      });
    }
  }
  for (const [key, actor] of actors) {
    if (present.has(key) || actor.leaving) continue;
    const at = standsIn(actor);
    const room = at === null ? undefined : roomByKey.get(at);
    if (!walk || !room) {
      actors.delete(key);
      continue;
    }
    actor.leaving = true;
    actor.roomKey = room.key;
    actor.via = null;
    actor.trip = null;
    actor.path = floorOf(room.layout).pathToDoor({ x: actor.x, y: actor.y });
  }
}

/** Puts an actor on its own seat, back from any trip or move. */
function seat(actor: Actor, rooms: readonly Room[]) {
  const room = rooms.find(({ key }) => key === actor.roomKey);
  if (room) {
    const at = floorOf(room.layout).seatPosition(actor.seat);
    actor.x = at.x;
    actor.y = at.y;
    actor.direction = room.layout.seats[actor.seat]?.direction ?? actor.direction;
  }
  actor.path = [];
  actor.trip = null;
  actor.via = null;
}

/**
 * Where a walk ends: its seat, out of the office, or through a door into the next room (its own
 * after a move, the lounge or back on a trip), or onto a lounge seat.
 */
function arrive(actor: Actor, rooms: readonly Room[]) {
  if (actor.leaving) return;
  const { trip } = actor;
  const own = ownFloor(actor, rooms);
  if (actor.via !== null && own) {
    actor.via = null;
    actor.x = own.door.x;
    actor.y = own.door.y;
    actor.path = own.pathToSeat(own.door, actor.seat);
  } else if (trip?.stage === "out") {
    const lounge = floorOf(LOUNGE_LAYOUT);
    trip.stage = "in";
    actor.x = lounge.door.x;
    actor.y = lounge.door.y;
    actor.path = lounge.pathToSeat(lounge.door, trip.loungeSeat);
  } else if (trip?.stage === "in") {
    trip.stage = "stay";
    actor.direction = LOUNGE_LAYOUT.seats[trip.loungeSeat]?.direction ?? actor.direction;
  } else if (trip?.stage === "back" && own) {
    actor.trip = null;
    actor.x = own.door.x;
    actor.y = own.door.y;
    actor.path = own.pathToSeat(own.door, actor.seat);
  } else {
    seat(actor, rooms);
  }
}

/** Sends a seated actor off to `loungeSeat`, to stay there `stayMs` once arrived. */
export function startTrip(
  actor: Actor,
  rooms: readonly Room[],
  loungeSeat: number,
  stayMs: number,
) {
  const own = ownFloor(actor, rooms);
  if (!own || actor.trip || isWalking(actor)) return;
  actor.trip = { stage: "out", loungeSeat, stayMs };
  actor.path = own.pathToDoor({ x: actor.x, y: actor.y });
}

/** Turns an actor on a trip back to its seat, the shortest way from wherever it is. */
export function endTrip(actor: Actor, rooms: readonly Room[]) {
  const { trip } = actor;
  const own = ownFloor(actor, rooms);
  if (!trip || !own) return;
  if (trip.stage === "out") {
    const at = own.seatPosition(actor.seat);
    actor.trip = null;
    actor.path = [...own.route({ x: actor.x, y: actor.y }, at), at];
  } else if (trip.stage !== "back") {
    trip.stage = "back";
    actor.path = floorOf(LOUNGE_LAYOUT).pathToDoor({ x: actor.x, y: actor.y });
  }
}

/** Something walking a path of tile centres: a character, the pet. */
export interface Walker {
  /** Tile centres still to walk, the end last; empty once it stands still. */
  path: Point[];
  /** Where it stands, in tiles of the room it is in (a character on a trip: the lounge). */
  x: number;
  y: number;
  direction: Direction;
  /** Tiles walked so far: its step alternates with it. */
  walked: number;
}

/** Walks up to `budget` tiles along the path; returns what is left once the path is done. */
export function walkAlong(walker: Walker, budget: number): number {
  let left = budget;
  while (left > 0) {
    const next = walker.path[0];
    if (!next) break;
    const dx = next.x - walker.x;
    const dy = next.y - walker.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 0) walker.direction = directionOf(dx, dy);
    if (distance > left) {
      walker.x += (dx / distance) * left;
      walker.y += (dy / distance) * left;
      walker.walked += left;
      return 0;
    }
    walker.x = next.x;
    walker.y = next.y;
    walker.walked += distance;
    left -= distance;
    walker.path.shift();
    if (walker.path.length === 0) break;
  }
  return left;
}

/**
 * Walks everyone `dtMs` further along their path, dropping those out of the office. With reduced
 * motion everyone is put on their own seat at once.
 */
export function stepActors(
  actors: Map<string, Actor>,
  rooms: readonly Room[],
  dtMs: number,
  reducedMotion: boolean,
) {
  for (const actor of actors.values()) {
    if (reducedMotion) {
      if (actor.leaving) actors.delete(actor.key);
      else if (isWalking(actor) || actor.trip) seat(actor, rooms);
      continue;
    }
    let budget = (WALK_SPEED * dtMs) / 1000;
    while (budget > 0 && actor.path.length > 0) {
      budget = walkAlong(actor, budget);
      if (actor.path.length === 0) arrive(actor, rooms);
    }
    if (actor.leaving && !isWalking(actor)) actors.delete(actor.key);
  }
}
