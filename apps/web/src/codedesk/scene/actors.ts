// Where each character is, as the scene animates it: newcomers walk in from their room's door to
// their seat, then sit; those already there when the scene opens sit at once; now and then one
// goes to sit in the lounge a while (a trip) and comes back. Mutated in place by the frame loop.
import { buildFloor, type Floor } from "../model/floor.ts";
import type { Direction, Point } from "../model/geometry.ts";
import { LOUNGE_LAYOUT, type RoomLayout } from "../model/layouts.ts";
import type { Room } from "../model/office.ts";
import type { CharacterState } from "../model/presence.ts";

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

export interface Actor {
  readonly key: string;
  /** Its own room and seat, which a trip leaves for a while. */
  roomKey: string;
  seat: number;
  /** Tile centres still to walk, the seat last; empty once seated. */
  path: Point[];
  /** Where it stands, in tiles of the room it is in: the lounge while away. */
  x: number;
  y: number;
  direction: Direction;
  /** Tiles walked so far: its step alternates with it. */
  walked: number;
  trip: Trip | null;
  state: CharacterState;
  /** The time it took on its state, on the frames' clock. */
  stateSince: number;
}

const floors = new WeakMap<RoomLayout, Floor>();

function floorOf(layout: RoomLayout): Floor {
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

function ownFloor(actor: Actor, rooms: readonly Room[]): Floor | null {
  const room = rooms.find(({ key }) => key === actor.roomKey);
  return room ? floorOf(room.layout) : null;
}

/** The way a walker heading by (dx, dy) tiles faces on screen. */
function directionOf(dx: number, dy: number): Direction {
  const across = dx - dy;
  const down = dx + dy;
  if (down < -0.15) return across < 0 ? "up-left" : "up-right";
  return across < 0 ? "down-left" : "down-right";
}

/**
 * Brings `actors` in line with the rooms' characters: those gone leave, newcomers (or those moved
 * to another room) come in at its door, those moved to another seat of their room walk there.
 * Without `walk` everyone is put straight on their seat. A changed state is noted at `time`.
 */
export function syncActors(
  actors: Map<string, Actor>,
  rooms: readonly Room[],
  walk: boolean,
  time: number,
) {
  const present = new Set<string>();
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
          : actor.state === character.state
            ? actor.stateSince
            : time;
      if (actor && actor.roomKey === room.key && actor.seat === character.seat) {
        actor.state = character.state;
        actor.stateSince = stateSince;
        continue;
      }
      const sameRoom = actor !== undefined && actor.roomKey === room.key && !isAway(actor);
      const from = sameRoom ? { x: actor.x, y: actor.y } : floor.door;
      const path = !walk
        ? []
        : sameRoom
          ? [...floor.route(from, seatAt), seatAt]
          : floor.pathToSeat(from, character.seat);
      const at = path.length > 0 ? from : seatAt;
      const direction = room.layout.seats[character.seat]?.direction ?? "down-right";
      actors.set(character.key, {
        key: character.key,
        roomKey: room.key,
        seat: character.seat,
        path,
        x: at.x,
        y: at.y,
        direction,
        walked: 0,
        trip: null,
        state: character.state,
        stateSince,
      });
    }
  }
  for (const key of actors.keys()) if (!present.has(key)) actors.delete(key);
}

/** Puts an actor on its own seat, back from any trip. */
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
}

/** Where a walk ends: its seat, or the next stage of its trip (through a door, onto a lounge seat). */
function arrive(actor: Actor, rooms: readonly Room[]) {
  const { trip } = actor;
  const own = ownFloor(actor, rooms);
  if (trip?.stage === "out") {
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

/**
 * Walks everyone `dtMs` further along their path. With reduced motion everyone is put on their
 * own seat at once.
 */
export function stepActors(
  actors: ReadonlyMap<string, Actor>,
  rooms: readonly Room[],
  dtMs: number,
  reducedMotion: boolean,
) {
  for (const actor of actors.values()) {
    if (reducedMotion) {
      if (isWalking(actor) || actor.trip) seat(actor, rooms);
      continue;
    }
    let budget = (WALK_SPEED * dtMs) / 1000;
    while (budget > 0 && actor.path.length > 0) {
      const next = actor.path[0];
      if (!next) break;
      const dx = next.x - actor.x;
      const dy = next.y - actor.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 0) actor.direction = directionOf(dx, dy);
      if (distance <= budget) {
        actor.x = next.x;
        actor.y = next.y;
        actor.walked += distance;
        budget -= distance;
        actor.path.shift();
        if (actor.path.length === 0) arrive(actor, rooms);
      } else {
        actor.x += (dx / distance) * budget;
        actor.y += (dy / distance) * budget;
        actor.walked += budget;
        budget = 0;
      }
    }
  }
}
