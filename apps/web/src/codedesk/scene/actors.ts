// Where each character is, as the scene animates it: newcomers walk in from their room's door to
// their seat, then sit; those already there when the scene opens sit at once. Mutated in place by
// the frame loop so a frame allocates nothing.
import { buildFloor, type Floor } from "../model/floor.ts";
import type { Direction, Point } from "../model/geometry.ts";
import type { RoomLayout } from "../model/layouts.ts";
import type { Room } from "../model/office.ts";

/** Tiles walked per second: OpenSpace's walking speed. */
export const WALK_SPEED = 4.2;

export interface Actor {
  readonly key: string;
  roomKey: string;
  seat: number;
  /** Tile centres still to walk, the seat last; empty once seated. */
  path: Point[];
  /** Where it stands, in tiles. */
  x: number;
  y: number;
  direction: Direction;
  /** Tiles walked so far: its step alternates with it. */
  walked: number;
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
 * Without `walk` everyone is put straight on their seat.
 */
export function syncActors(actors: Map<string, Actor>, rooms: readonly Room[], walk: boolean) {
  const present = new Set<string>();
  for (const room of rooms) {
    if (room.kind === "home") continue;
    const floor = floorOf(room.layout);
    for (const character of room.characters) {
      present.add(character.key);
      const seatAt = floor.seatPosition(character.seat);
      const actor = actors.get(character.key);
      if (actor && actor.roomKey === room.key && actor.seat === character.seat) continue;
      const sameRoom = actor !== undefined && actor.roomKey === room.key;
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
      });
    }
  }
  for (const key of actors.keys()) if (!present.has(key)) actors.delete(key);
}

function seat(actor: Actor, rooms: readonly Room[]) {
  const last = actor.path.at(-1);
  if (last) {
    actor.x = last.x;
    actor.y = last.y;
  }
  actor.path = [];
  const room = rooms.find(({ key }) => key === actor.roomKey);
  actor.direction = room?.layout.seats[actor.seat]?.direction ?? actor.direction;
}

/**
 * Walks everyone `dtMs` further along their path; returns whether anyone still walks. With
 * reduced motion everyone is seated at once.
 */
export function stepActors(
  actors: ReadonlyMap<string, Actor>,
  rooms: readonly Room[],
  dtMs: number,
  reducedMotion: boolean,
): boolean {
  let walking = false;
  for (const actor of actors.values()) {
    if (!isWalking(actor)) continue;
    if (reducedMotion) {
      seat(actor, rooms);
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
        if (actor.path.length === 0) seat(actor, rooms);
      } else {
        actor.x += (dx / distance) * budget;
        actor.y += (dy / distance) * budget;
        actor.walked += budget;
        budget = 0;
      }
    }
    if (isWalking(actor)) walking = true;
  }
  return walking;
}
