// Derived from OpenSpace src/room/scene.ts and src/room/cozy/CozyView.tsx (sendUser), MIT, see
// ../NOTICE: the user's own character in the room zoomed into. At home it starts at its desk;
// elsewhere it comes in standing through the door. A click on the floor walks it there round the
// furniture, a click on a free spot (layout.spots) sits it there. Mutated in place by the frames.
import { TILE_UNITS } from "../model/floor.ts";
import { ORIGIN, type Place, type Point } from "../model/geometry.ts";
import type { RoomLayout } from "../model/layouts.ts";
import { WALK_SPEED, floorOf, walkAlong, type Walker } from "./actors.ts";

export interface SelfActor extends Walker {
  readonly roomKey: string;
  readonly layout: RoomLayout;
  /** The spot it sits on, or sits on once its walk is over; null while it stands. */
  spot: number | null;
  /** Walking out through the door: gone once there. */
  leaving: boolean;
}

/** The user in the room `roomKey` zoomed into: `kept` while it stays there. */
export function selfIn(
  kept: SelfActor | null,
  roomKey: string,
  layout: RoomLayout,
  home: boolean,
): SelfActor {
  if (kept?.roomKey === roomKey && kept.layout === layout) return kept;
  const desk = layout.spots[0];
  if (home && desk) {
    const at = tileOfPlace(desk);
    return {
      roomKey,
      layout,
      path: [],
      ...at,
      direction: desk.direction,
      walked: 0,
      spot: 0,
      leaving: false,
    };
  }
  const floor = floorOf(layout);
  return {
    roomKey,
    layout,
    path: [floor.inside],
    x: floor.door.x,
    y: floor.door.y,
    direction: "down-right",
    walked: 0,
    spot: null,
    leaving: false,
  };
}

const tileOfPlace = (place: Place) => ({ x: place.u / TILE_UNITS, y: place.v / TILE_UNITS });

/** The floor tile under a point of the room's pixels, `z` pixels up. */
function tileAt(point: Point, z = 0): Point {
  const across = point.x - ORIGIN.x;
  const down = 2 * (point.y + z - ORIGIN.y) + 1;
  return { x: (across + down) / 2 / TILE_UNITS, y: (down - across) / 2 / TILE_UNITS };
}

/** A tile is a small target on screen: the free spot nearest the click, within a tile of it. */
function nearestSpot(spots: readonly Place[], point: Point, taken: ReadonlySet<number>) {
  let found: number | null = null;
  let best = 1;
  for (const [index, place] of spots.entries()) {
    if (taken.has(index)) continue;
    const at = tileOfPlace(place);
    const clicked = tileAt(point, place.lift);
    const distance = Math.hypot(clicked.x - at.x, clicked.y - at.y);
    if (distance <= best) {
      best = distance;
      found = index;
    }
  }
  return found;
}

/**
 * A click at `point` (the room's pixels): the user sits on the free spot there, or walks there round
 * the furniture. `taken`: the spots someone else sits on. Returns whether it goes anywhere.
 */
export function sendSelf(
  self: SelfActor,
  point: Point,
  taken: ReadonlySet<number>,
  reducedMotion: boolean,
): boolean {
  const floor = floorOf(self.layout);
  const from = { x: self.x, y: self.y };
  self.leaving = false;
  const spot = nearestSpot(self.layout.spots, point, taken);
  const place = spot === null ? undefined : self.layout.spots[spot];
  if (place) {
    if (self.spot === spot && self.path.length === 0) return false;
    const at = tileOfPlace(place);
    self.spot = spot;
    self.path = [...floor.route(from, at), at];
  } else {
    const tile = tileAt(point);
    if (!floor.isWalkable(tile)) return false;
    self.spot = null;
    self.path = floor.route(from, tile);
  }
  if (reducedMotion) settle(self);
  return true;
}

function settle(self: SelfActor) {
  const end = self.path.at(-1);
  if (end) {
    self.x = end.x;
    self.y = end.y;
  }
  self.path = [];
  const place = self.spot === null ? undefined : self.layout.spots[self.spot];
  if (place) self.direction = place.direction;
}

/** Sends the user out through the room's door; false when it has none. */
export function leaveSelf(self: SelfActor): boolean {
  if (!self.layout.door) return false;
  self.spot = null;
  self.leaving = true;
  self.path = floorOf(self.layout).pathToDoor({ x: self.x, y: self.y });
  return true;
}

/** Out through the door: the room may close. */
export const isGone = (self: SelfActor) => self.leaving && self.path.length === 0;

/** Walks the user `dtMs` on, facing its spot's way once sat on it. */
export function stepSelf(self: SelfActor, dtMs: number, reducedMotion: boolean) {
  if (self.path.length === 0) return;
  if (reducedMotion) return settle(self);
  walkAlong(self, (WALK_SPEED * dtMs) / 1000);
  if (self.path.length === 0) settle(self);
}

/** Where the user sits, while seated: its spot. */
export const seatOf = (self: SelfActor): Place | null =>
  self.path.length === 0 && self.spot !== null ? (self.layout.spots[self.spot] ?? null) : null;
