// Derived from OpenSpace src/room/cozy/floor.ts and src/room/paths.ts (MIT, see ../NOTICE).
// A room's floor as people walk it, in tiles of TILE_UNITS room units. Furniture blocks its tiles,
// but a seat's own tile stays free and is walked onto last.
import { ROOM_UNITS, type Area, type Place, type Point } from "./geometry.ts";
import type { RoomLayout } from "./layouts.ts";

export const TILE_UNITS = 8;
const FLOOR_TILES = ROOM_UNITS / TILE_UNITS;
const WALL_MARGIN = 0.2;

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

const tileKey = (x: number, y: number) => `${x},${y}`;
const tileCenter = (tile: Point): Point => ({
  x: Math.floor(tile.x) + 0.5,
  y: Math.floor(tile.y) + 0.5,
});
const tileOf = (u: number, v: number): Point => ({ x: u / TILE_UNITS, y: v / TILE_UNITS });

/**
 * The shortest tile route (breadth-first, eight directions, never cutting a blocked corner), as
 * tile centres after the starting tile. Straight to the goal when none exists.
 */
function route(from: Point, to: Point, isFree: (x: number, y: number) => boolean): Point[] {
  const start = { x: Math.floor(from.x), y: Math.floor(from.y) };
  const goal = { x: Math.floor(to.x), y: Math.floor(to.y) };
  const startKey = tileKey(start.x, start.y);
  const goalKey = tileKey(goal.x, goal.y);
  const previous = new Map<string, Point | null>([[startKey, null]]);
  const queue: Point[] = [start];
  for (let head = 0; head < queue.length; head++) {
    const tile = queue[head];
    if (tile === undefined || (tile.x === goal.x && tile.y === goal.y)) break;
    for (const [dx, dy] of STEPS) {
      const x = tile.x + dx;
      const y = tile.y + dy;
      if (previous.has(tileKey(x, y)) || !isFree(x, y)) continue;
      if (dx && dy && !(isFree(tile.x + dx, tile.y) && isFree(tile.x, tile.y + dy))) continue;
      previous.set(tileKey(x, y), tile);
      queue.push({ x, y });
    }
  }
  if (!previous.has(goalKey)) return [tileCenter(goal)];
  const tiles: Point[] = [];
  let at: Point | null = goal;
  while (at !== null && tileKey(at.x, at.y) !== startKey) {
    tiles.unshift(tileCenter(at));
    at = previous.get(tileKey(at.x, at.y)) ?? null;
  }
  return tiles.length > 0 ? tiles : [tileCenter(goal)];
}

export interface Floor {
  /** Where people come in (on the left wall), and one step inside. */
  readonly door: Point;
  readonly inside: Point;
  isFreeTile(x: number, y: number): boolean;
  isWalkable(tile: Point): boolean;
  /** Through the aisles: never across another seat's tile, but the one it starts or ends on. */
  route(from: Point, to: Point): Point[];
  pathToSeat(from: Point, seat: number): Point[];
  pathToDoor(from: Point): Point[];
  seatPosition(seat: number): Point;
}

const under = (area: Area, u: number, v: number) =>
  u >= area.u0 && u < area.u1 && v >= area.v0 && v < area.v1;

/**
 * Whether what stands on `area` hides someone at (u, v): they are behind it along one side of the
 * floor and not in front of it along the other. Never while they are on it.
 */
export const hides = (area: Area, u: number, v: number) =>
  u < area.u1 && v < area.v1 && !under(area, u, v);

const seatTile = (place: Place) => tileOf(place.u, place.v);

export function buildFloor(layout: RoomLayout): Floor {
  const seats = layout.seats.map(seatTile);
  const spots = layout.spots.map(seatTile);
  const avoided = new Set(
    [...seats, ...spots].map((at) => tileKey(Math.floor(at.x), Math.floor(at.y))),
  );
  const blocked = new Set<string>();
  for (let x = 0; x < FLOOR_TILES; x++) {
    for (let y = 0; y < FLOOR_TILES; y++) {
      const u = (x + 0.5) * TILE_UNITS;
      const v = (y + 0.5) * TILE_UNITS;
      if (!avoided.has(tileKey(x, y)) && layout.furniture.some((box) => under(box, u, v))) {
        blocked.add(tileKey(x, y));
      }
    }
  }
  const isFreeTile = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < FLOOR_TILES && y < FLOOR_TILES && !blocked.has(tileKey(x, y));
  const fallback = spots[0] ?? { x: FLOOR_TILES / 2, y: FLOOR_TILES / 2 };
  const doorway = layout.door && tileOf(0, (layout.door.a0 + layout.door.a1) / 2);
  const door = doorway ? { x: 0.3, y: doorway.y } : fallback;
  const inside = doorway ? { x: 1.5, y: doorway.y } : fallback;

  const aisleRoute = (from: Point, to: Point) => {
    const ends = new Set([
      tileKey(Math.floor(from.x), Math.floor(from.y)),
      tileKey(Math.floor(to.x), Math.floor(to.y)),
    ]);
    return route(
      from,
      to,
      (x, y) => isFreeTile(x, y) && (!avoided.has(tileKey(x, y)) || ends.has(tileKey(x, y))),
    );
  };
  const seatPosition = (seat: number): Point => {
    const at = seats[seat];
    if (at === undefined) throw new RangeError(`No seat ${seat} in this room`);
    return at;
  };

  return {
    door,
    inside,
    isFreeTile,
    isWalkable: (tile) =>
      tile.x >= WALL_MARGIN &&
      tile.y >= WALL_MARGIN &&
      tile.x <= FLOOR_TILES - WALL_MARGIN &&
      tile.y <= FLOOR_TILES - WALL_MARGIN &&
      isFreeTile(Math.floor(tile.x), Math.floor(tile.y)),
    route: aisleRoute,
    pathToSeat: (from, seat) => {
      const at = seatPosition(seat);
      return [...aisleRoute(from, at), at];
    },
    pathToDoor: (from) => [...aisleRoute(from, door), door],
    seatPosition,
  };
}
