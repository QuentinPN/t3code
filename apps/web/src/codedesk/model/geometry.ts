// Derived from OpenSpace src/room/cozy/geometry.ts and src/room/geometry.ts (MIT, see ../NOTICE).
// A room's floor runs 0 to ROOM_UNITS along u (towards the bottom right) and v (towards the bottom
// left); its far corner is where the two walls meet. Two units across are one pixel down (2:1 iso).

export interface Point {
  readonly x: number;
  readonly y: number;
}

export type Direction = "up-right" | "down-right" | "down-left" | "up-left";

export const ROOM_UNITS = 128;
export const WALL_HEIGHT = 100;
export const WALL_THICKNESS = 6;
export const ORIGIN: Point = { x: 136, y: 110 };
export const ROOM_BOX = { width: 272, height: 242 } as const;
const ROOM_GAP = 10;

export function iso(u: number, v: number, z = 0): Point {
  return { x: ORIGIN.x + u - v, y: ORIGIN.y + Math.floor((u + v) / 2) - z };
}

/** A stretch of the floor, from (u0, v0) to (u1, v1). */
export interface Area {
  readonly u0: number;
  readonly u1: number;
  readonly v0: number;
  readonly v1: number;
}

/** What stands on the floor, on its `Area`, `height` pixels up. */
export interface Footprint extends Area {
  readonly height: number;
}

export const around = (u: number, v: number, half: number, height: number): Footprint => ({
  u0: u - half,
  u1: u + half,
  v0: v - half,
  v1: v + half,
  height,
});

/** A place to sit, facing `direction`, `lift` pixels up (the seat's height). */
export interface Place {
  readonly u: number;
  readonly v: number;
  readonly direction: Direction;
  readonly lift: number;
}

/**
 * A desk at the back ('back', facing the right wall, `length` along u, its person seen from
 * behind) or on the right ('side', facing the left wall, `length` along v, seen from the front).
 */
export interface Desk {
  readonly kind: "back" | "side";
  readonly u: number;
  readonly v: number;
  readonly length: number;
}

export const DESK_COUNT = 4;

export function deskPlace(desk: Desk): Place {
  return desk.kind === "back"
    ? { u: desk.u + 14, v: desk.v + 26, direction: "up-right", lift: 11 }
    : { u: desk.u - 12, v: desk.v + 25, direction: "down-right", lift: 11 };
}

/**
 * Two seated people closer than PERSON_SPACING across the screen must be SEATED_HEIGHT apart
 * down it, or one head hides the other. Both match OpenSpace's HD sprites (24 px head, 32 px
 * seated); a renderer with taller or wider sprites must raise them.
 */
export const PERSON_SPACING = 24;
export const SEATED_HEIGHT = 32;

/** A couch, its back against a wall: (u, v) its far corner; along v unless `alongU`. */
export interface Couch {
  readonly u: number;
  readonly v: number;
  readonly depth: number;
  readonly length: number;
  readonly alongU?: true;
}

export const onCouchAt = (couch: Couch, across: number, along: number): readonly [number, number] =>
  couch.alongU ? [couch.u + along, couch.v + across] : [couch.u + across, couch.v + along];

export const couchFootprint = (couch: Couch, height: number): Footprint => {
  const [u1, v1] = onCouchAt(couch, couch.depth, couch.length);
  return { u0: couch.u, u1, v0: couch.v, v1, height };
};

export const feetOf = (place: Place): Point => iso(place.u, place.v, place.lift);

export interface Overview {
  readonly width: number;
  readonly height: number;
  /** Each room's box top-left corner; the first slot is the one nearest the middle. */
  readonly slots: readonly Point[];
}

/**
 * Rooms tiled like a honeycomb: every other row shifted by half a room so a room of the next row
 * fits between two floors above it. The first slot (home) is the cell nearest the middle.
 */
export function overviewLayout(count: number): Overview {
  const columns = Math.max(1, Math.ceil(Math.sqrt(count)));
  const rows = Math.max(1, Math.ceil(count / columns));
  const stepX = ROOM_BOX.width + ROOM_GAP;
  const stepY =
    iso(ROOM_UNITS, 0).y - iso(-WALL_THICKNESS, -WALL_THICKNESS, WALL_HEIGHT).y + ROOM_GAP;
  const staggered = rows > 1 && count > columns;
  const cells: Point[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns && cells.length < count; column++) {
      cells.push({
        x: column * stepX + (staggered && row % 2 === 1 ? stepX / 2 : 0),
        y: row * stepY,
      });
    }
  }
  const middle = {
    x: cells.reduce((sum, cell) => sum + cell.x, 0) / cells.length,
    y: cells.reduce((sum, cell) => sum + cell.y, 0) / cells.length,
  };
  const distance = (cell: Point) => Math.hypot(cell.x - middle.x, cell.y - middle.y);
  const home = cells.reduce(
    (best, cell, index) => (distance(cell) < distance(cells[best] ?? cell) ? index : best),
    0,
  );
  const slots = [...cells.slice(home, home + 1), ...cells.filter((_, index) => index !== home)];
  return {
    width: Math.max(...cells.map((cell) => cell.x)) + ROOM_BOX.width,
    height: Math.max(...cells.map((cell) => cell.y)) + ROOM_BOX.height,
    slots,
  };
}
