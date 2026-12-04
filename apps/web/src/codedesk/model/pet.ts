// Derived from OpenSpace src/room/pet.ts and src/room/cozy/home-pet.ts (MIT, see ../NOTICE): how
// the user's pet lives at home. It strolls to a free tile to sit or wash, now and then goes to its
// bed to sleep or comes to sit by the user, and a click gets a cuddle. Each pick is a roll seeded
// by the pet and the count of its errands, so the same pet at the same point does the same. Pure.
import { buildFloor, TILE_UNITS } from "./floor.ts";
import { ROOM_UNITS, type Point } from "./geometry.ts";
import { mixHash } from "./hash.ts";
import type { RoomLayout } from "./layouts.ts";

export type PetActivity = "walk" | "sit" | "wash" | "sleep";
export type PetRest = Exclude<PetActivity, "walk">;

/** Tiles per second: a pet strolls. */
export const PET_SPEED = 1.5;
export const HEART_MS = 1600;
const HEART_DELAYS = [0, 180, 360, 540] as const;
/** How long a cuddle keeps it sitting, at least. */
export const CUDDLE_MS = 4000;
/** Of its errands, how many lead to its bed and how many to the user; the others anywhere free. */
const ODDS = { bed: 0.25, user: 0.35 } as const;
/** How far from the user it sits down, in tiles at most. */
const NEAR = 2;
const SALT = { errand: 0x5e7, pick: 0x9a1, wash: 0x3c4, rest: 0x77d } as const;

/** Where a home's pet sleeps: on the floor at (u, v), `z` pixels up (on a cushion, a quilt). */
export interface PetBed {
  readonly u: number;
  readonly v: number;
  readonly z: number;
}

/**
 * Where a home's pet goes, in tiles: its bed, `bedZ` pixels up, and the free tile it climbs onto
 * it from; the tiles by the user, and the other free ones (tile centres).
 */
export interface PetGrounds {
  readonly bed: Point;
  readonly bedZ: number;
  readonly bedside: Point;
  readonly byUser: readonly Point[];
  readonly free: readonly Point[];
}

const tileOf = (u: number, v: number): Point => ({
  x: Math.floor(u / TILE_UNITS) + 0.5,
  y: Math.floor(v / TILE_UNITS) + 0.5,
});
const keyOf = (tile: Point) => `${Math.floor(tile.x)},${Math.floor(tile.y)}`;
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * The grounds of a home: the tiles reached from the user (at its first spot) through the free ones,
 * but its spots (where people sit) and those along the back walls. Without a bed of its own, it
 * sleeps on the floor, on the free tile farthest from the user.
 */
export function petGrounds(layout: RoomLayout, bed?: PetBed): PetGrounds {
  const floor = buildFloor(layout);
  const spots = new Set(layout.spots.map(({ u, v }) => keyOf(tileOf(u, v))));
  const start = layout.spots[0];
  const user = start ? tileOf(start.u, start.v) : tileOf(ROOM_UNITS / 2, ROOM_UNITS / 2);
  const reached = new Map([[keyOf(user), user]]);
  const queue = [user];
  for (let head = 0; head < queue.length; head++) {
    const tile = queue[head];
    if (!tile) break;
    for (const [dx, dy] of NEIGHBOURS) {
      const next = { x: tile.x + dx, y: tile.y + dy };
      const key = keyOf(next);
      if (reached.has(key) || spots.has(key)) continue;
      if (!floor.isFreeTile(Math.floor(next.x), Math.floor(next.y))) continue;
      reached.set(key, next);
      queue.push(next);
    }
  }
  const free = [...reached.values()].filter(
    (tile) => tile.x > 1 && tile.y > 1 && !spots.has(keyOf(tile)),
  );
  if (free.length === 0) {
    return { bed: user, bedZ: 0, bedside: user, byUser: [], free: [user] };
  }
  const byUser = free
    .filter((tile) => Math.max(Math.abs(tile.x - user.x), Math.abs(tile.y - user.y)) <= NEAR)
    .toSorted((a, b) => gap(a, user) - gap(b, user))
    .slice(0, 3);
  if (!bed) {
    const far = free.reduce((best, tile) => (gap(tile, user) > gap(best, user) ? tile : best));
    return { bed: far, bedZ: 0, bedside: far, byUser, free };
  }
  const at = { x: bed.u / TILE_UNITS, y: bed.v / TILE_UNITS };
  const bedside = free.reduce((best, tile) => (gap(tile, at) < gap(best, at) ? tile : best));
  return { bed: at, bedZ: bed.z, bedside, byUser, free };
}

/** A number in [0, 1), the same for the same pet, errand and purpose. */
const roll = (seed: number, n: number, salt: number) => mixHash(seed ^ salt, n) / 2 ** 32;

const pick = (tiles: readonly Point[], at: number, fallback: Point) =>
  tiles[Math.floor(at * tiles.length)] ?? fallback;

export interface PetErrand {
  readonly to: Point;
  readonly doing: PetRest;
}

/** Where the pet seeded `seed` goes on its `n`th errand, and what it does there. */
export function petErrand(seed: number, n: number, grounds: PetGrounds): PetErrand {
  const errand = roll(seed, n, SALT.errand);
  const at = roll(seed, n, SALT.pick);
  if (errand < ODDS.bed) return { to: grounds.bed, doing: "sleep" };
  if (errand < ODDS.bed + ODDS.user && grounds.byUser.length > 0) {
    return { to: pick(grounds.byUser, at, grounds.bed), doing: "sit" };
  }
  return {
    to: pick(grounds.free, at, grounds.bed),
    doing: roll(seed, n, SALT.wash) < 0.7 ? "sit" : "wash",
  };
}

/** How long it does `doing` at the end of its `n`th errand: 14 to 30 s asleep, else 3 to 9 s. */
export function restMs(seed: number, n: number, doing: PetRest): number {
  const at = roll(seed, n, SALT.rest);
  return doing === "sleep" ? 14_000 + at * 16_000 : 3000 + at * 6000;
}

/** Which of its two drawings it shows at `time`: its legs while it walks, else its tail. */
export const petFrame = (activity: PetActivity, time: number): 0 | 1 =>
  Math.floor(time / (activity === "walk" ? 160 : 900)) % 2 ? 1 : 0;

/** When each heart of a cuddle at `time` rises. */
export const cuddleHearts = (time: number) => HEART_DELAYS.map((delay) => time + delay);

/** How long its words show over its head. */
export const SPEECH_MS = 1800;
/** How long after it comes in it first speaks by itself. */
export const FIRST_SPEECH_MS = 9000;
/** How long it keeps quiet after speaking by itself, from a roll in [0, 1): 18 to 40 s. */
export const quietMs = (roll: number) => 18_000 + roll * 22_000;

/** Which of its `count` lines it says next, from a roll in [0, 1): never the one it just `said`. */
export function nextLine(said: number | null, count: number, roll: number): number {
  if (said === null || count < 2) return Math.floor(roll * count);
  const other = Math.floor(roll * (count - 1));
  return other >= said % count ? other + 1 : other;
}

/** Whether a heart still rises at `time`: the pet shows its happy face meanwhile. */
export const isCuddled = (hearts: readonly number[], time: number) =>
  hearts.some((born) => time >= born && time - born < HEART_MS);
