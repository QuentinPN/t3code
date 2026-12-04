// Where things are in the scene and what a point of it falls on: every room around the home in the
// overview, or one room alone once zoomed. Pure.
import { TILE_UNITS } from "../model/floor.ts";
import {
  ROOM_BOX,
  ROOM_UNITS,
  WALL_HEIGHT,
  WALL_THICKNESS,
  deskPlace,
  feetOf,
  iso,
  type Point,
} from "../model/geometry.ts";
import type { DoorSpot } from "../model/layouts.ts";
import type { Character, Office, Room } from "../model/office.ts";
import { hitTest, type HitBox } from "../engine/hitTest.ts";
import { clockShape } from "../art/clock.ts";
import { cozyDepth, onDeskShape, shapeOf } from "../art/decor.ts";
import { designOfHome } from "../art/home/index.ts";
import { FIGURE_WIDTH, figureHeight } from "../art/people.ts";
import { petTop } from "../art/pets-hd/sprite.ts";
import { wallX, wallY, type PixelGrid } from "../art/pixels.ts";
import { ambianceOf, boardShape, clockOf } from "../art/roomArt.ts";
import { isAway, isWalking, type Actor } from "./actors.ts";
import { petLift, type ScenePet } from "./pet.ts";

/** Where the plate under a room goes, in its pixels: its name, then "+" and its "+N". */
export const PLATE = { x: 80, y: ROOM_BOX.height - 24, width: 112, height: 13 } as const;
export const PLUS = { x: PLATE.x + PLATE.width + 2, y: PLATE.y, width: 13, height: 13 } as const;
export const OVERFLOW = { x: PLUS.x + PLUS.width + 2, y: PLATE.y, width: 20, height: 13 } as const;

export type SceneTarget =
  | { readonly kind: "thread"; readonly threadKey: string }
  /** `seat`: the free desk under the pointer, if that is what starts it. */
  | { readonly kind: "newThread"; readonly projectKey: string; readonly seat?: number }
  | { readonly kind: "room"; readonly roomKey: string }
  /** The user's pet at home: a click cuddles it. */
  | { readonly kind: "pet" }
  /** A room's wall clock: a click tells the time. */
  | { readonly kind: "clock"; readonly roomKey: string }
  /** The user's own computer at home: a click opens a terminal. */
  | { readonly kind: "pc" }
  /** The door of the room zoomed into: a click walks the user out to all the rooms. */
  | { readonly kind: "door"; readonly roomKey: string }
  /** A project room's wall board: a click opens the Kanban board on its project. */
  | { readonly kind: "board"; readonly roomKey: string };

export interface PlacedRoom {
  readonly room: Room;
  /** Its box's top left corner in the scene. */
  readonly at: Point;
}

/** The rooms shown: all of them at their slots, or the zoomed one alone at the origin. */
export function placedRooms(office: Office, zoomedKey: string | null): PlacedRoom[] {
  const zoomed = zoomedKey === null ? undefined : office.rooms.find(({ key }) => key === zoomedKey);
  return zoomed
    ? [{ room: zoomed, at: { x: 0, y: 0 } }]
    : office.rooms.map((room) => ({ room, at: room.slot }));
}

export const sceneWorld = (office: Office, zoomed: boolean) =>
  zoomed ? ROOM_BOX : { width: office.width, height: office.height };

/** Someone's feet in the scene: on their seat, or where they walk. */
export function feetIn(placed: PlacedRoom, seat: number, actor: Actor | undefined): Point {
  const local =
    actor !== undefined && isWalking(actor)
      ? iso(actor.x * TILE_UNITS, actor.y * TILE_UNITS)
      : feetOf(placed.room.layout.seats[seat] ?? { u: 0, v: 0, lift: 0, direction: "down-right" });
  return { x: local.x + placed.at.x, y: local.y + placed.at.y };
}

/** Where the pet's paws are in the scene, in the home placed at `at`. */
export function petFeetIn(at: Point, pet: ScenePet["actor"]): Point {
  const local = iso(pet.x * TILE_UNITS, pet.y * TILE_UNITS, petLift(pet));
  return { x: local.x + at.x, y: local.y + at.y };
}

/** Someone drawn in a room, on one of its seats (or walking there). */
export interface Occupant {
  readonly character: Character;
  readonly seat: number;
  readonly actor: Actor | undefined;
}

/**
 * Who is drawn in a room: its characters but those away in the lounge or still walking out of
 * another room, and those walking through it: out of the office or to another room, and in the
 * lounge those visiting it, on the seat their trip took.
 */
export function occupantsOf(room: Room, actors: ReadonlyMap<string, Actor>): Occupant[] {
  if (room.kind === "home") return [];
  const here: Occupant[] = [];
  for (const character of room.characters) {
    const actor = actors.get(character.key);
    if (!actor || (!isAway(actor) && actor.via === null)) {
      here.push({ character, seat: character.seat, actor });
    }
  }
  for (const actor of actors.values()) {
    const { character, trip } = actor;
    if (actor.via === room.key || (actor.leaving && actor.roomKey === room.key)) {
      here.push({ character, seat: actor.seat, actor });
    } else if (room.kind === "lounge" && trip && isAway(actor)) {
      here.push({ character, seat: trip.loungeSeat, actor });
    }
  }
  return here;
}

/** The seats of a project room nobody sits at. */
function freeSeats(room: Room): number[] {
  if (room.kind !== "project") return [];
  const taken = new Set(room.characters.map(({ seat }) => seat));
  return room.layout.seats.map((_, seat) => seat).filter((seat) => !taken.has(seat));
}

/** A desk and its chair, as drawn: what a click on a free desk falls on. */
export function deskBox(room: Room, seat: number, at: Point): Omit<HitBox, "id" | "z"> | null {
  const desk = room.layout.desks[seat];
  if (!desk) return null;
  const place = deskPlace(desk);
  const [u0, u1, v0, v1] =
    desk.kind === "back"
      ? [desk.u, desk.u + desk.length, desk.v, Math.max(desk.v + 14, place.v + 6)]
      : [Math.min(desk.u, place.u - 10), desk.u + 14, desk.v, desk.v + desk.length];
  const left = iso(u0, v1).x;
  const right = iso(u1, v0).x;
  const top = iso(u0, v0, 40).y;
  const bottom = iso(u1, v1).y;
  return { x: left + at.x, y: top + at.y, w: right - left, h: bottom - top };
}

/** Something drawn in a room placed at `at`: its box, only its own pixels hit. */
const shapeBox = (shape: PixelGrid, at: Point) => ({
  x: at.x + shape.x0,
  y: at.y + shape.y0,
  w: shape.width,
  h: shape.height,
  contains: (point: Point) => shape.get(point.x - at.x, point.y - at.y) !== null,
});

const PET_HIT_WIDTH = 24;

/** A doorway on the left wall as drawn, with its frame: `a` along the wall, `z` up. */
export function doorFrame({ a0, a1, height }: DoorSpot) {
  return { a0: a0 - 2, a1: a1 + 2, z1: height + 3 };
}

/** The door of a room placed at `at`: what a click on it falls on, its frame's pixels. */
function doorBox(door: DoorSpot, at: Point): Omit<HitBox, "id" | "z"> {
  const frame = doorFrame(door);
  const [left, right] = [wallX("left", frame.a1 - 1), wallX("left", frame.a0) + 1];
  // Further along the left wall is further down the screen.
  const top = wallY("left", frame.a0, frame.z1);
  const bottom = wallY("left", frame.a1 - 1, 0) + 1;
  return {
    x: at.x + left,
    y: at.y + top,
    w: right - left,
    h: bottom - top,
    contains: (point) => {
      const a = wallX("left", 0) - (point.x - at.x);
      const z = wallY("left", Math.floor(a), 0) - (point.y - at.y);
      return a >= frame.a0 && a < frame.a1 && z >= 0 && z < frame.z1;
    },
  };
}

export const ROOM_OUTLINE: readonly Point[] = [
  iso(-WALL_THICKNESS, -WALL_THICKNESS, WALL_HEIGHT),
  iso(ROOM_UNITS, -WALL_THICKNESS, WALL_HEIGHT),
  iso(ROOM_UNITS, -WALL_THICKNESS),
  iso(ROOM_UNITS, ROOM_UNITS),
  iso(-WALL_THICKNESS, ROOM_UNITS),
  iso(-WALL_THICKNESS, ROOM_UNITS, WALL_HEIGHT),
];

/** Whether a point of a room's box falls on the room as drawn, walls and floor. */
function insideRoom(point: Point): boolean {
  let sign = 0;
  for (let index = 0; index < ROOM_OUTLINE.length; index++) {
    const a = ROOM_OUTLINE[index];
    const b = ROOM_OUTLINE[(index + 1) % ROOM_OUTLINE.length];
    if (!a || !b) continue;
    const cross = (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
    if (cross === 0) continue;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}

export interface SceneTargets {
  readonly boxes: readonly HitBox[];
  readonly targets: ReadonlyMap<string, SceneTarget>;
}

/**
 * What can be clicked: characters (but those walking out), the pet and the user's computer at
 * home, each room's clock, "+" and free desks, and, with `boards`, each project room's board.
 * Characters and the pet are on top, the lowest feet in front; the clocks and boards, on the walls,
 * under everything.
 */
export function sceneTargets(
  placed: readonly PlacedRoom[],
  actors: ReadonlyMap<string, Actor>,
  zoomed: boolean,
  pet: ScenePet | null = null,
  boards = false,
): SceneTargets {
  const boxes: HitBox[] = [];
  const targets = new Map<string, SceneTarget>();
  for (const entry of placed) {
    const { room, at } = entry;
    const clock = `clock:${room.key}`;
    boxes.push({ id: clock, ...shapeBox(clockShape(clockOf(room)), at), z: 0 });
    targets.set(clock, { kind: "clock", roomKey: room.key });
    if (room.kind === "home") {
      const { pc } = designOfHome(room.home);
      boxes.push({ id: "pc", ...shapeBox(shapeOf(pc, pc), at), z: 1 });
      targets.set("pc", { kind: "pc" });
    }
    if (room.kind === "home" && pet) {
      const feet = petFeetIn(at, pet.actor);
      const height = petTop(pet.choice) + 2;
      boxes.push({
        id: "pet",
        x: feet.x - PET_HIT_WIDTH / 2,
        y: feet.y - height,
        w: PET_HIT_WIDTH,
        h: height + 2,
        z: 3 + feet.y / 10_000,
      });
      targets.set("pet", { kind: "pet" });
    }
    if (zoomed && room.layout.door) {
      const door = `door:${room.key}`;
      boxes.push({ id: door, ...doorBox(room.layout.door, at), z: 0.5 });
      targets.set(door, { kind: "door", roomKey: room.key });
    }
    if (room.kind === "project") {
      const plus = `plus:${room.key}`;
      boxes.push({
        id: plus,
        x: at.x + PLUS.x,
        y: at.y + PLUS.y,
        w: PLUS.width,
        h: PLUS.height,
        z: 2,
      });
      targets.set(plus, { kind: "newThread", projectKey: room.key });
      if (boards) {
        const board = `board:${room.key}`;
        boxes.push({ id: board, ...shapeBox(boardShape(ambianceOf(room)), at), z: 0 });
        targets.set(board, { kind: "board", roomKey: room.key });
      }
      const style = ambianceOf(room).deskStyle;
      for (const seat of freeSeats(room)) {
        const box = deskBox(room, seat, at);
        const desk = room.layout.desks[seat];
        if (!box || !desk) continue;
        const id = `desk:${room.key}:${seat}`;
        // Desks overlap on screen: only one's own pixels hit it, the one in front winning.
        boxes.push({
          id,
          ...box,
          z: 1 + cozyDepth(desk.u, desk.v) / 10_000,
          contains: (point) => onDeskShape(desk, style, point.x - at.x, point.y - at.y),
        });
        targets.set(id, { kind: "newThread", projectKey: room.key, seat });
      }
    }
    for (const { character, seat, actor } of occupantsOf(room, actors)) {
      if (actor?.leaving) continue;
      const feet = feetIn(entry, seat, actor);
      const height = figureHeight(character.look, actor && isWalking(actor) ? "walk" : "sit");
      const id = `thread:${character.key}`;
      boxes.push({
        id,
        x: feet.x - FIGURE_WIDTH / 2,
        y: feet.y - height,
        w: FIGURE_WIDTH,
        h: height,
        z: 3 + feet.y / 10_000,
      });
      targets.set(id, { kind: "thread", threadKey: character.key });
    }
  }
  return { boxes, targets };
}

const onPlate = (point: Point) =>
  point.x >= PLATE.x &&
  point.x < PLATE.x + PLATE.width &&
  point.y >= PLATE.y &&
  point.y < PLATE.y + PLATE.height;

/**
 * What a scene point falls on: a target, else (in the overview) the room under it or its plate,
 * front first.
 */
export function targetAt(
  point: Point,
  placed: readonly PlacedRoom[],
  { boxes, targets }: SceneTargets,
  zoomed: boolean,
): SceneTarget | null {
  const hit = hitTest(boxes, point);
  const target = hit ? targets.get(hit.id) : undefined;
  if (target) return target;
  if (zoomed) return null;
  let found: PlacedRoom | null = null;
  for (const entry of placed) {
    const local = { x: point.x - entry.at.x, y: point.y - entry.at.y };
    if (!insideRoom(local) && !onPlate(local)) continue;
    if (!found || entry.at.y > found.at.y) found = entry;
  }
  return found ? { kind: "room", roomKey: found.room.key } : null;
}

export function targetId(target: SceneTarget | null) {
  switch (target?.kind) {
    case undefined:
      return null;
    case "pet":
    case "pc":
      return target.kind;
    case "thread":
      return `thread:${target.threadKey}`;
    case "room":
      return `room:${target.roomKey}`;
    case "clock":
      return `clock:${target.roomKey}`;
    case "door":
      return `door:${target.roomKey}`;
    case "board":
      return `board:${target.roomKey}`;
    case "newThread":
      return `new:${target.projectKey}:${target.seat ?? ""}`;
  }
}
