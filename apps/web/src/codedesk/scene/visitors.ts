// Derived from OpenSpace src/room/visitors.ts (MIT, see ../NOTICE): a free member comes in through
// a project room's door, stands by its host to chat a while and walks out again, or early once it
// gets a thread, its host leaves or office life is off. Mutated in place by the frame loop.
import type { CrewMember, Look } from "@t3tools/contracts";

import { TILE_UNITS, type Floor } from "../model/floor.ts";
import type { Point } from "../model/geometry.ts";
import type { ProjectRoom, Room } from "../model/office.ts";
import { pickVisit, visitRollBetween, type Host } from "../model/visitors.ts";
import {
  directionOf,
  floorOf,
  isAway,
  isWalking,
  walkAlong,
  type Actor,
  type Walker,
} from "./actors.ts";

/** Tiles per second: a stroll, slower than going to work. */
const STROLL_SPEED = 2.6;

/** The tiles round a seat a visitor may stand on, the nearest sides first. */
const BESIDE = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
] as const;

export interface Visitor extends Walker {
  readonly memberId: string;
  readonly name: string;
  readonly look: Look;
  readonly roomKey: string;
  readonly hostKey: string;
  /** Where it stands by its host. */
  readonly spot: Point;
  stage: "in" | "stay" | "out";
  /** How long it still stays once there. */
  stayMs: number;
}

/** Whether office life is on, and the members free to drop by. */
export interface OfficeLife {
  readonly enabled: boolean;
  readonly free: readonly CrewMember[];
}

/** Sat at its own desk in its own room, not about to leave it: someone to visit. */
const seated = (actor: Actor | undefined): actor is Actor =>
  actor !== undefined &&
  !isWalking(actor) &&
  !isAway(actor) &&
  actor.via === null &&
  !actor.leaving;

function hostsOf(rooms: readonly Room[], actors: ReadonlyMap<string, Actor>): Host[] {
  const hosts: Host[] = [];
  for (const room of rooms) {
    if (room.kind !== "project") continue;
    for (const { key } of room.characters) {
      if (seated(actors.get(key))) hosts.push({ roomKey: room.key, key });
    }
  }
  return hosts;
}

const tileOf = (point: Point) => `${Math.floor(point.x)},${Math.floor(point.y)}`;

/** A free tile beside a seat: walkable, nobody's seat or spot, nobody else standing there. */
function spotBeside(
  room: ProjectRoom,
  floor: Floor,
  seat: number,
  visitors: ReadonlyMap<string, Visitor>,
): Point | null {
  const taken = new Set(
    [...room.layout.seats, ...room.layout.spots].map(({ u, v }) =>
      tileOf({ x: u / TILE_UNITS, y: v / TILE_UNITS }),
    ),
  );
  for (const visitor of visitors.values()) taken.add(tileOf(visitor.spot));
  const at = floor.seatPosition(seat);
  for (const [dx, dy] of BESIDE) {
    const spot = { x: Math.floor(at.x) + dx + 0.5, y: Math.floor(at.y) + dy + 0.5 };
    if (floor.isWalkable(spot) && !taken.has(tileOf(spot))) return spot;
  }
  return null;
}

function leave(visitor: Visitor, floor: Floor) {
  visitor.stage = "out";
  visitor.path = floor.pathToDoor({ x: visitor.x, y: visitor.y });
}

/**
 * Walks the visitors `dtMs` on, sends them home when their visit is over or called off, and lets
 * in the one due between `time - dtMs` and `time`. Without office life, or with reduced motion,
 * nobody visits.
 */
export function stepVisitors(
  visitors: Map<string, Visitor>,
  rooms: readonly Room[],
  actors: ReadonlyMap<string, Actor>,
  life: OfficeLife,
  time: number,
  dtMs: number,
  reducedMotion: boolean,
) {
  if (!life.enabled || reducedMotion) {
    visitors.clear();
    return;
  }
  for (const visitor of visitors.values()) {
    const room = rooms.find(({ key }) => key === visitor.roomKey);
    if (room?.kind !== "project") {
      visitors.delete(visitor.memberId);
      continue;
    }
    const floor = floorOf(room.layout);
    const host = actors.get(visitor.hostKey);
    const welcome =
      life.free.some(({ id }) => id === visitor.memberId) &&
      seated(host) &&
      host.roomKey === room.key;
    if (visitor.stage !== "out" && !welcome) leave(visitor, floor);
    walkAlong(visitor, (STROLL_SPEED * dtMs) / 1000);
    if (visitor.path.length > 0) continue;
    if (visitor.stage === "out") {
      visitors.delete(visitor.memberId);
    } else if (visitor.stage === "in") {
      visitor.stage = "stay";
      if (host) {
        const at = floor.seatPosition(host.seat);
        visitor.direction = directionOf(at.x - visitor.x, at.y - visitor.y);
      }
    } else {
      visitor.stayMs -= dtMs;
      if (visitor.stayMs <= 0) leave(visitor, floor);
    }
  }
  const roll = visitRollBetween(time - dtMs, time);
  if (roll === null) return;
  const visit = pickVisit(
    roll,
    life.free.map(({ id }) => id),
    hostsOf(rooms, actors),
    [...visitors.values()],
  );
  const member = visit && life.free.find(({ id }) => id === visit.memberId);
  const room = visit && rooms.find(({ key }) => key === visit.roomKey);
  const host = visit && actors.get(visit.hostKey);
  if (!visit || !member || room?.kind !== "project" || !host) return;
  const floor = floorOf(room.layout);
  const spot = spotBeside(room, floor, host.seat, visitors);
  if (!spot) return;
  visitors.set(member.id, {
    memberId: member.id,
    name: member.name,
    look: member.look,
    roomKey: room.key,
    hostKey: visit.hostKey,
    spot,
    stage: "in",
    stayMs: visit.stayMs,
    path: [...floor.route(floor.door, spot), spot],
    x: floor.door.x,
    y: floor.door.y,
    direction: "down-right",
    walked: 0,
  });
}
