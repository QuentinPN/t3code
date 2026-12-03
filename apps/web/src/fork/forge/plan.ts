// Where anvils and furniture go, and what the walkers do between strikes. Art pixels throughout.
import { MAX_DWARVES } from "./agents";

export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Anvil extends Point {
  readonly dir: number;
}
export interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export const STRIP_H = 45;
export const FLOOR_Y = 39; // the strip's floor line (feet)
export const LAVA_W = 10; // the room's stone rim + lava, inset from each pane edge
const DOOR_X = LAVA_W + 6; // the room's door, top-left
const WALK_SPEED = 0.02; // art px per ms

/** Slots alternate sides, innermost first: 0 left, 1 right, 2 left, ... */
export const slotPlace = (slot: number) => ({
  side: slot % 2 ? 1 : 0,
  index: Math.floor(slot / 2),
});

/** Strip: three anvils on each side of the furnace, spread over the half. */
export function stripAnvils(w: number): Anvil[] {
  const cx = Math.floor(w / 2);
  const inner = 34;
  const span = Math.max(30, cx - inner - 22);
  return Array.from({ length: MAX_DWARVES }, (_, slot) => {
    const { side, index } = slotPlace(slot);
    const off = inner + 6 + Math.round(((index + 0.5) * span) / 3);
    return { x: side ? cx + off - 6 : cx - off + 6, y: FLOOR_Y, dir: side ? -1 : 1 };
  });
}
/** Where a dwarf stands to strike. */
export const standAt = (anvil: Anvil): Point => ({ x: anvil.x - anvil.dir * 9, y: anvil.y });
function anvilSpan(anvil: Anvil): [number, number] {
  const stand = standAt(anvil).x;
  return [Math.min(anvil.x - 7, stand - 6), Math.max(anvil.x + 7, stand + 6)];
}

// Furniture: size of each piece (w x h art px, feet on the bottom row), in placing priority.
const PROPS = {
  ale: { w: 14, h: 13 },
  rug: { w: 10, h: 3 },
  table: { w: 20, h: 9 },
  cart: { w: 14, h: 11 },
  ingots: { w: 12, h: 14 },
  quench: { w: 14, h: 6 },
  bellows: { w: 12, h: 8 },
  weapons: { w: 13, h: 14 },
  // The room's own pieces.
  feast: { w: 36, h: 14 },
  keg: { w: 10, h: 10 },
  crates: { w: 20, h: 18 },
  firepit: { w: 14, h: 9 },
  bench: { w: 12, h: 4 },
  grind: { w: 16, h: 12 },
  chest: { w: 16, h: 11 },
  // On the wall.
  banner: { w: 8, h: 12 },
  torch: { w: 6, h: 10 },
  shield: { w: 7, h: 7 },
} as const;
export type PropId = keyof typeof PROPS;
const FLOOR_ITEMS: PropId[] = [
  "ale",
  "rug",
  "table",
  "cart",
  "ingots",
  "quench",
  "bellows",
  "weapons",
];

export type ZoneId = "smithy" | "store" | "tavern" | "nook";
export interface Prop {
  readonly id: PropId;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly zone?: ZoneId | undefined;
}

/**
 * Places items along [lo, hi], clear of the keep-out spans and `pad` apart: each in the middle
 * of the widest free gap, in priority order; an item with no gap left is dropped.
 */
function layoutProps(
  lo: number,
  hi: number,
  keepOuts: ReadonlyArray<readonly [number, number]>,
  ids: readonly PropId[],
  sizeOf: (id: PropId) => number,
  pad = 2,
) {
  let gaps: Array<[number, number]> = [[lo, hi]];
  for (const [a, b] of keepOuts)
    gaps = gaps.flatMap(([g0, g1]): Array<[number, number]> =>
      b < g0 || a > g1
        ? [[g0, g1]]
        : (
            [
              [g0, a - 1],
              [b + 1, g1],
            ] satisfies Array<[number, number]>
          ).filter(([x0, x1]) => x1 > x0),
    );
  const placed: Array<{ id: PropId; at: number }> = [];
  for (const id of ids) {
    const size = sizeOf(id);
    let best = -1;
    let bestWidth = -1;
    gaps.forEach(([g0, g1], i) => {
      if (g1 - g0 >= size + 2 * pad && g1 - g0 > bestWidth) {
        best = i;
        bestWidth = g1 - g0;
      }
    });
    const gap = gaps[best];
    if (!gap) continue;
    const [g0, g1] = gap;
    const at = Math.round(g0 + (g1 - g0 - size) / 2);
    gaps.splice(best, 1, [g0, at], [at + size, g1]);
    placed.push({ id, at });
  }
  return placed;
}
/**
 * Strip floor: between the doors (and the theme props inside them), clear of the furnace and
 * the event spots beside it, and of every anvil.
 */
export function stripProps(w: number): Prop[] {
  const cx = Math.floor(w / 2);
  const keepOuts: Array<[number, number]> = [[cx - 36, cx + 36], ...stripAnvils(w).map(anvilSpan)];
  return layoutProps(30, w - 31, keepOuts, FLOOR_ITEMS, (id) => PROPS[id].w, 1).map(
    ({ id, at }) => ({ id, x: at, y: FLOOR_Y, ...PROPS[id] }),
  );
}
// Room wall: torches, banners and shields at an even pitch between the door, racks, lamps and
// shields at both ends and the pipes and balloons in the middle; torches at the ends of each run.
const WALL_PITCH = 22;
function wallProps(w: number, top: number): Prop[] {
  const cx = Math.round(w / 2);
  const runs = [
    [DOOR_X + 62, cx - 58],
    [cx + 78, w - DOOR_X - 64],
  ] as const;
  const placed: Prop[] = [];
  for (const [a, b] of runs) {
    const n = Math.floor((b - a) / WALL_PITCH);
    for (let i = 0; i < n; i++) {
      const k = Math.min(i, n - 1 - i);
      const id = k % 2 === 0 ? "torch" : k % 4 === 1 ? "banner" : "shield";
      const mid = a + ((i + 0.5) * (b - a)) / n;
      const y = top + (id === "banner" ? 19 : id === "torch" ? 22 : 17);
      placed.push({ id, x: Math.round(mid - PROPS[id].w / 2), y, ...PROPS[id] });
    }
  }
  return placed;
}

// The hall is a grid of CELL px cells: each piece takes whole cells, aisles stay free and walkers
// keep to free cells. The smithy (furnace, bellows, trough, two wings of anvils) is placed first;
// the store, tavern and nook take the space left and drop what does not fit.

export const CELL = 8;
const WALL_H = 28; // the room's wall band, from room.top to the floor
const FREE = 0;
const AISLE = 1; // walked on, never furnished
export const SOLID = 2;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface Grid {
  readonly gx: number;
  readonly gy: number;
  readonly cols: number;
  readonly rows: number;
  readonly cells: Uint8Array;
}

/** Where a walker stands in a cell (feet). */
const cellPoint = (grid: Grid, i: number): Point => ({
  x: grid.gx + (i % grid.cols) * CELL + 4,
  y: grid.gy + Math.floor(i / grid.cols) * CELL + 6,
});
export const cellAt = (grid: Grid, p: Point) =>
  clamp(Math.floor((p.y - grid.gy) / CELL), 0, grid.rows - 1) * grid.cols +
  clamp(Math.floor((p.x - grid.gx) / CELL), 0, grid.cols - 1);

/**
 * Breadth-first over the cells nobody's furniture takes, from cell `start`, until cell `goal`
 * (which may be taken) is reached, if one is given: each reached cell's previous one, else -1.
 */
function flood(grid: Grid, start: number, goal = -1) {
  const { cols, cells } = grid;
  const prev = new Int32Array(cells.length).fill(-1);
  prev[start] = start;
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    if (goal >= 0 && (prev[goal] ?? -1) >= 0) break;
    const i = queue[q]!;
    const c = i % cols;
    for (const n of [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, i - cols, i + cols]) {
      if (n < 0 || n >= cells.length || (prev[n] ?? -1) >= 0) continue;
      if (cells[n] === SOLID && n !== goal) continue;
      prev[n] = i;
      queue.push(n);
    }
  }
  return prev;
}
/**
 * A walk from `from` to `to` through the cells nobody's furniture takes (the goal's own may be
 * taken: a seat, an anvil), in straight runs: the points where it turns, then `to`. Straight
 * there when no way exists.
 */
function gridPath(grid: Grid, from: Point, to: Point): Point[] {
  if (!grid.cols || !grid.rows) return [to];
  const start = cellAt(grid, from);
  const goal = cellAt(grid, to);
  const prev = flood(grid, start, goal);
  if ((prev[goal] ?? -1) < 0 || start === goal) return [to];
  const chain = [start];
  for (let i = goal; i !== start; i = prev[i] ?? start) chain.splice(1, 0, i);
  const turns: Point[] = [];
  for (let k = 1; k < chain.length - 1; k++) {
    if (chain[k]! - chain[k - 1]! !== chain[k + 1]! - chain[k]!)
      turns.push(cellPoint(grid, chain[k]!));
  }
  // From the point to its cell's centre, the runs, then from the last cell's centre to the point.
  const first = cellPoint(grid, start);
  const last = cellPoint(grid, goal);
  const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
  return [...(same(first, from) ? [] : [first]), ...turns, ...(same(last, to) ? [] : [last]), to];
}

/** The point a fraction k (0 to 1) of the way along a polyline, and which way it goes there. */
export function pointAlong(points: readonly Point[], k: number) {
  const legs = points
    .slice(1)
    .map(
      (p, i) =>
        Math.abs(p.x - points[i]!.x) + Math.abs(p.y - points[i]!.y) ||
        Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y),
    );
  let left = clamp(k, 0, 1) * legs.reduce((sum, d) => sum + d, 0);
  let dir = 0;
  for (let i = 0; i < legs.length; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const leg = legs[i]!;
    if (b.x !== a.x) dir = Math.sign(b.x - a.x);
    if (left <= leg && leg > 0) {
      const t = left / leg;
      return { x: Math.round(a.x + (b.x - a.x) * t), y: Math.round(a.y + (b.y - a.y) * t), dir };
    }
    left -= leg;
  }
  const end = points.at(-1) ?? { x: 0, y: 0 };
  return { x: Math.round(end.x), y: Math.round(end.y), dir };
}

export interface Zone extends Box {
  readonly id: ZoneId;
}
export interface Rail {
  readonly x: number;
  readonly y: number;
  readonly w: number;
}
export type SpotKey = "a" | "b" | "c" | "d";
export interface Furnace {
  readonly cx: number;
  readonly top: number;
  readonly bottom: number;
  readonly mouthY: number;
  readonly poolY: number;
}

/** What every scene's layout has: anvils, doors, the walks in, furniture and the walkers' world. */
export interface SceneLayout {
  readonly cx: number;
  readonly anvils: readonly Anvil[];
  readonly doors: readonly Point[];
  readonly entries: ReadonlyArray<readonly Point[]>;
  readonly props: readonly Prop[];
  readonly wall: readonly Prop[];
  readonly forge: Box;
  readonly world: World;
}
export interface RoomPlan extends SceneLayout {
  readonly ft: number;
  readonly grid: Grid;
  readonly zones: readonly Zone[];
  readonly rails: readonly Rail[];
  readonly spots: Readonly<Record<SpotKey, Point>>;
  readonly furnace: Furnace;
}

/**
 * The floor plan of a room w x h art px whose wall band starts at `top`. `column` is the chat
 * column's [x0, x1] (art px), kept clear of the anvils; none on the board, where the smithy takes
 * the middle. Pure: the same size gives the same plan.
 */
export function planRoom(
  w: number,
  h: number,
  { top = 12, column = null }: { top?: number; column?: readonly [number, number] | null } = {},
): RoomPlan {
  const ft = top + WALL_H;
  const cx = Math.round(w / 2);
  const gx = LAVA_W + 4;
  const cols = Math.max(0, Math.floor((w - 2 * gx) / CELL));
  const rows = Math.max(0, Math.floor((h - 2 - ft) / CELL));
  const cells = new Uint8Array(cols * rows);
  const grid: Grid = { gx, gy: ft, cols, rows, cells };
  const X = (c: number) => gx + c * CELL;
  const Y = (r: number) => ft + r * CELL;
  const colAt = (x: number) => Math.floor((x - gx) / CELL);
  const inGrid = (c: number, r: number) => c >= 0 && r >= 0 && c < cols && r < rows;
  const fits = (c0: number, r0: number, cw: number, ch: number) => {
    for (let r = r0; r < r0 + ch; r++)
      for (let c = c0; c < c0 + cw; c++)
        if (!inGrid(c, r) || cells[r * cols + c] !== FREE) return false;
    return true;
  };
  const set = (c0: number, r0: number, cw: number, ch: number, v: number) => {
    for (let r = r0; r < r0 + ch; r++)
      for (let c = c0; c < c0 + cw; c++)
        if (inGrid(c, r)) cells[r * cols + c] = Math.max(cells[r * cols + c] ?? 0, v);
  };
  const span = (id: PropId) =>
    [Math.ceil(PROPS[id].w / CELL), Math.ceil(PROPS[id].h / CELL)] as const;
  const props: Prop[] = [];
  const rails: Rail[] = [];
  const zones: Zone[] = [];
  // A piece with its feet on row `feet`, its footprint's left column c, centred in its cells.
  function put(id: PropId, c: number, feet: number, zone: ZoneId) {
    const [cw, ch] = span(id);
    if (!fits(c, feet - ch + 1, cw, ch)) return null;
    set(c, feet - ch + 1, cw, ch, SOLID);
    const p: Prop = {
      id,
      x: X(c) + Math.floor((cw * CELL - PROPS[id].w) / 2),
      y: Y(feet + 1) - 1,
      ...PROPS[id],
      zone,
    };
    props.push(p);
    return p;
  }
  // Pieces side by side on row `feet`, from column `from` towards `to` (both included), `gap`
  // columns apart; one that does not fit where it would go moves along, and is dropped at the end.
  function lineUp(
    ids: readonly PropId[],
    from: number,
    to: number,
    feet: number,
    zone: ZoneId,
    gap = 0,
  ) {
    const step = from <= to ? 1 : -1;
    let c = from;
    for (const id of ids) {
      const [cw] = span(id);
      for (; step > 0 ? c + cw - 1 <= to : c - cw + 1 >= to; c += step) {
        if (put(id, step > 0 ? c : c - cw + 1, feet, zone)) {
          c += step * (cw + gap);
          break;
        }
      }
    }
  }
  // A spot kept for event and theme decor (about 14 x 16 px, feet at y): its cells stay empty.
  const reserve = (x: number, y: number): Point => {
    const r0 = Math.floor((y - 15 - ft) / CELL);
    set(
      colAt(x - 7),
      r0,
      colAt(x + 7) - colAt(x - 7) + 1,
      Math.floor((y - ft) / CELL) - r0 + 1,
      SOLID,
    );
    return { x, y };
  };

  // The furnace and its pool against the middle of the wall, the door's threshold, the walkway
  // along the bottom.
  const coreL = colAt(cx - 26);
  const coreR = colAt(cx + 25);
  set(colAt(cx - 35), 0, colAt(cx + 35) - colAt(cx - 35) + 1, 1, SOLID);
  set(coreL, 0, coreR - coreL + 1, 5, SOLID);
  const door = { x: DOOR_X + 6, y: ft + 1 };
  set(0, 0, 3, 2, AISLE);

  // The smithy's wings: three anvils down each side of the middle (out of the chat column), a
  // walkway on both sides of each wing. Short rooms take a second column per wing; wings so close
  // in that they meet the furnace start below it.
  const half = Math.max(58, Math.round(cols * CELL * 0.16));
  const [innerL, innerR] = column ?? [cx - half, cx + half];
  const wing = [
    clamp(colAt(innerL) - 3, 1, Math.max(1, cols - 4)),
    clamp(Math.ceil((innerR - gx) / CELL), 1, Math.max(1, cols - 4)),
  ] as const;
  const first = wing.every((c) => fits(c, 2, 3, 3)) ? 4 : 7;
  const perColumn = clamp(Math.floor((rows - first + 1) / 3), 1, 3);
  const stations: Array<readonly [number, number, number]> = [];
  const anvils = Array.from({ length: MAX_DWARVES }, (_, slot): Anvil => {
    const { side, index } = slotPlace(slot);
    const dir = side ? -1 : 1;
    const home = side ? wing[1] : wing[0];
    let c = clamp(home - dir * 4 * Math.floor(index / perColumn), 0, Math.max(0, cols - 3));
    // The first dwarves take the bottom anvils on the board (its cards stack from the top), the
    // top ones in the chat (the composer covers the bottom).
    const j = column ? index % perColumn : perColumn - 1 - (index % perColumn);
    let feet =
      perColumn > 1
        ? first + Math.round((j * (rows - 2 - first)) / (perColumn - 1))
        : Math.max(2, rows - 2);
    // No room there (a cramped room): the free place nearest the wing, from the bottom up.
    if (!fits(c, feet - 2, 3, 3)) {
      const near = [...Array(Math.max(0, cols - 2)).keys()].toSorted(
        (a, b) => Math.abs(a - home) - Math.abs(b - home),
      );
      const found = [true, false]
        .flatMap((roomy) =>
          [...Array(Math.max(0, rows - 3)).keys()].flatMap((k) =>
            near.map((nc) => [nc, rows - 2 - k, roomy] as const),
          ),
        )
        .find(([nc, nf, roomy]) => (roomy ? fits(nc - 1, nf - 2, 5, 3) : fits(nc, nf - 2, 3, 3)));
      if (found) [c, feet] = found;
    }
    set(c, feet - 2, 3, 3, SOLID);
    stations.push([c, feet, side]);
    return { x: X(c) + (side ? 10 : 14), y: Y(feet + 1) - 1, dir };
  });
  for (const [c] of stations) {
    set(c - 1, 0, 1, rows, AISLE);
    set(c + 3, 0, 1, rows, AISLE);
  }
  set(0, rows - 1, cols, 1, AISLE);
  const wingCols = (side: number) => stations.filter((s) => s[2] === side).map(([c]) => c);
  zones.push({ id: "smithy", x0: X(coreL - 2), y0: ft, x1: X(coreR + 3), y1: Y(5) });

  // Bellows and quench trough beside the furnace, and the event spots below them.
  put("bellows", coreL - 2, 2, "smithy");
  put("quench", coreR + 1, 2, "smithy");
  const spots = {
    a: reserve(X(coreL - 1), Y(5) - 1),
    b: reserve(X(coreR + 2), Y(5) - 1),
    c: reserve(DOOR_X + 26, ft + 12),
    d: reserve(w - DOOR_X - 8, ft + 12),
  };

  // The other zones: the store and the tavern in the outer bands, or in the middle beside the
  // furnace when that is wider (the chat's narrow gutters); the nook in the middle between.
  type Band = readonly [number, number];
  const outer: readonly [Band, Band] = [
    [0, Math.min(...wingCols(0)) - 1],
    [Math.max(...wingCols(1)) + 4, cols],
  ];
  const mid: Band = [Math.max(...wingCols(0)) + 4, Math.min(...wingCols(1)) - 1];
  const third = Math.max(coreL - 2 - mid[0], Math.round((mid[1] - mid[0]) / 3));
  const wider = (a: Band, b: Band) => (a[1] - a[0] >= b[1] - b[0] ? a : b);
  const storeBand = wider(outer[0], [
    mid[0],
    Math.max(mid[0], Math.min(mid[0] + third, coreL - 2)),
  ]);
  const tavernBand = wider(outer[1], [
    Math.min(mid[1], Math.max(mid[1] - third, coreR + 3)),
    mid[1],
  ]);
  const nookBand = [
    storeBand === outer[0] ? mid[0] : storeBand[1] + 1,
    tavernBand === outer[1] ? mid[1] : tavernBand[0] - 1,
  ] as const;

  // The store, against the left wall: shelves and racks along the back wall from the corner,
  // racks down the side wall, the ore cart on its rail along the bottom, crates at the rail's end.
  const store = { c0: storeBand[0], c1: storeBand[1] - 1 };
  if (store.c1 - store.c0 >= 2) {
    zones.push({ id: "store", x0: X(store.c0), y0: ft, x1: X(store.c1 + 1), y1: Y(rows - 1) });
    lineUp(
      ["ingots", "weapons", "ingots", "weapons", "ingots", "weapons"],
      store.c0,
      store.c1,
      1,
      "store",
    );
    set(store.c0, 2, store.c1 - store.c0 + 1, 1, AISLE);
    const rail = rows - 2;
    if (rail > 8) {
      rails.push({ x: X(store.c0), y: Y(rail + 1) - 1, w: (store.c1 - store.c0 + 1) * CELL });
      lineUp(["crates"], store.c0, store.c1, rail, "store");
      lineUp(["cart"], store.c1, store.c0, rail, "store");
      set(store.c0, rail - 3, store.c1 - store.c0 + 1, 1, AISLE);
    }
    for (let feet = 5; feet <= rail - 5; feet += 3) put("weapons", store.c0, feet, "store");
    // Rows of shelves and of crates down the middle, a walkway between each.
    for (let feet = 6, k = 0; feet <= rail - 5; feet += 5, k++)
      lineUp(
        Array<PropId>(6).fill(k % 2 ? "crates" : "ingots"),
        store.c0 + 3,
        store.c1 - 1,
        feet,
        "store",
        k % 2,
      );
  }

  // The tavern, against the right wall: the ale barrel and kegs along the back wall, long tables
  // down the room with a walkway between.
  const tavern = { c0: tavernBand[0], c1: tavernBand[1] - 1 };
  if (tavern.c1 - tavern.c0 >= 1) {
    lineUp(["ale", "keg", "keg", "keg", "keg"], tavern.c0, tavern.c1, 1, "tavern");
    set(tavern.c0, 2, tavern.c1 - tavern.c0 + 1, 1, AISLE);
    const width = tavern.c1 - tavern.c0 + 1;
    const id = width >= 5 ? "feast" : "table";
    const [tw] = span(id);
    const across = clamp(Math.floor((width + 1) / (tw + 2)), 1, 2);
    const c0 = tavern.c0 + Math.floor((width - across * (tw + 2) + 2) / 2);
    const n = clamp(Math.floor((rows - 4) / 5), 1, 3);
    for (let i = 0; i < n; i++) {
      const feet = 5 + (n > 1 ? Math.round((i * (rows - 8)) / (n - 1)) : 0);
      for (let k = 0; k < across; k++) put(id, c0 + k * (tw + 2), feet, "tavern");
    }
    // A mat under each table.
    for (const p of props)
      if (p.id === id)
        zones.push({
          id: "tavern",
          x0: p.x - 3,
          y0: p.y - p.h - 2,
          x1: p.x + p.w + 3,
          y1: p.y + 3,
        });
  }

  // The nook in the middle, below the furnace: the grindstone and chest, then a rug with a fire
  // pit, benches on both sides and the cat's basket.
  const nook = { c0: nookBand[0], c1: nookBand[1] - 1, r0: 6, r1: rows - 2 };
  const nw = nook.c1 - nook.c0 + 1;
  if (nw >= 4 && nook.r1 - nook.r0 >= 3) {
    const mc = nook.c0 + Math.floor(nw / 2);
    lineUp(["grind"], mc - 2, nook.c0, nook.r0 + 1, "nook");
    lineUp(["chest"], mc + 1, nook.c1, nook.r0 + 1, "nook");
    set(nook.c0, nook.r0 + 2, nw, 1, AISLE);
    const rugW = Math.min(nw - 2, 10);
    const rugH = Math.min(nook.r1 - nook.r0 - 3, 6);
    if (rugH >= 3 && rugW >= 4) {
      const r0 = nook.r0 + 3 + Math.floor((nook.r1 - nook.r0 - 3 - rugH) / 2);
      const c0 = mc - Math.floor(rugW / 2);
      zones.push({ id: "nook", x0: X(c0), y0: Y(r0), x1: X(c0 + rugW), y1: Y(r0 + rugH) });
      const fr = r0 + Math.floor(rugH / 2);
      put("firepit", mc - 1, fr, "nook");
      put("bench", mc - 4, fr, "nook");
      put("bench", mc + 2, fr, "nook");
      put("rug", mc - 1, fr + 2, "nook");
    }
  }
  // The barrel (for breaks) and the cat's basket go somewhere even when their zone does not fit:
  // the first free place from the bottom.
  for (const [id, zone] of [
    ["ale", "tavern"],
    ["rug", "nook"],
  ] as const) {
    for (let feet = rows - 2; feet > 0 && !props.some((p) => p.id === id); feet--)
      for (let c = 0; c < cols && !put(id, c, feet, zone); c++);
  }

  // Pockets no walkway reaches from the door are closed, so nobody wanders into one.
  if (cols && rows) {
    const reached = flood(grid, cellAt(grid, door));
    cells.forEach((v, i) => {
      if (v !== SOLID && (reached[i] ?? -1) < 0) cells[i] = SOLID;
    });
  }
  const entries = anvils.map((a) => [door, ...gridPath(grid, door, standAt(a))]);
  return {
    ft,
    cx,
    grid,
    zones,
    rails,
    props,
    anvils,
    entries,
    doors: [door, door],
    spots,
    furnace: { cx, top: ft - 22, bottom: ft + 14, mouthY: ft, poolY: ft + 30 },
    wall: wallProps(w, top),
    forge: { x0: cx - 8, y0: ft - 1, x1: cx + 8, y1: ft + 13 },
    world: worldOf(props, { grid }),
  };
}

export interface Spot extends Point {
  readonly face?: number | undefined;
}
export interface Spots {
  readonly ale: readonly Spot[];
  readonly seat: readonly Spot[];
  readonly cart: readonly Spot[];
  readonly rug: readonly Spot[];
}
/** What the scene's walkers need: the strip's lane and its x range, or the room's floor grid. */
export interface World {
  readonly lane: number | null;
  readonly range: readonly [number, number] | null;
  readonly grid: Grid | null;
  readonly open: readonly number[];
  /** How much floor there is to roam. */
  readonly room: number;
  readonly spots: Spots;
}

/** Where dwarves use the furniture: before the barrel, on the benches, by the cart, on the rug. */
function spotsOf(props: readonly Prop[], lane: number | null): Spots {
  const ale: Spot[] = [];
  const seat: Spot[] = [];
  const cart: Spot[] = [];
  const rug: Spot[] = [];
  for (const p of props) {
    const front = lane ?? p.y + 2;
    if (p.id === "ale") ale.push({ x: p.x + p.w + 2, y: front, face: -1 });
    if (p.id === "table")
      seat.push({ x: p.x + 2, y: p.y, face: 1 }, { x: p.x + p.w - 3, y: p.y, face: -1 });
    // At a long table, face to face on its front bench.
    if (p.id === "feast")
      seat.push({ x: p.x + 8, y: p.y, face: 1 }, { x: p.x + p.w - 9, y: p.y, face: -1 });
    if (p.id === "cart") cart.push({ x: p.x - 3, y: front, face: 1 });
    if (p.id === "rug") rug.push({ x: p.x + Math.floor(p.w / 2), y: p.y });
  }
  return { ale, seat, cart, rug };
}
export function worldOf(
  props: readonly Prop[],
  {
    lane = null,
    range = null,
    grid = null,
  }: { lane?: number | null; range?: readonly [number, number] | null; grid?: Grid | null },
): World {
  const open = grid ? [...grid.cells.keys()].filter((i) => grid.cells[i] !== SOLID) : [];
  const room = lane !== null && range ? range[1] - range[0] : open.length;
  return { lane, range, grid, open, room, spots: spotsOf(props, lane) };
}

/**
 * Apprentices fill a quiet forge: two with little going on, fewer as agents get to work or room
 * runs short, none in a busy or cramped forge.
 */
export const apprenticeCount = (working: number, room: number) =>
  room < 60 ? 0 : Math.max(0, Math.min(room < 160 ? 1 : 2, 2 - Math.floor(working / 2)));
/** A working dwarf's next drink: 40 s to 2 min from now. */
export const nextBreakAt = (rng: () => number, now: number) => now + 40_000 + rng() * 80_000;

/** A random place to stand: on the lane, or in an open cell of the floor. */
export function pickWander(rng: () => number, world: World): Point | null {
  if (world.lane !== null && world.range)
    return {
      x: Math.round(world.range[0] + rng() * (world.range[1] - world.range[0])),
      y: world.lane,
    };
  if (!world.grid || !world.open.length) return null;
  return cellPoint(world.grid, world.open[Math.floor(rng() * world.open.length)]!);
}

export type Act = "drink" | "sit" | "sweep" | "pick" | "drop" | "chat" | "cheer";
export interface Step extends Point {
  readonly stay?: number | undefined;
  readonly act?: Act | null | undefined;
  readonly face?: number | undefined;
  readonly carry?: boolean | undefined;
  readonly talk?: number | undefined;
}

type Errand = "wander" | "sweep" | "drink" | "sit" | "carry";
const ERRANDS: ReadonlyArray<readonly [Errand, number, keyof Spots | null]> = [
  ["wander", 3, null],
  ["sweep", 2, null],
  ["drink", 2, "ale"],
  ["sit", 2, "seat"],
  ["carry", 2, "cart"],
];
/** An apprentice's next errand, as steps. Errands needing furniture only come up when it is there. */
export function pickErrand(rng: () => number, world: World): Step[] {
  const open = ERRANDS.filter(([, , need]) => !need || world.spots[need].length);
  let r = rng() * open.reduce((sum, [, weight]) => sum + weight, 0);
  const [kind] = open.find(([, weight]) => (r -= weight) < 0) ?? open[0]!;
  const one = (list: readonly Spot[]) => list[Math.floor(rng() * list.length)]!;
  const stay = (min: number, spread: number) => Math.round(min + rng() * spread);
  const wander = () => pickWander(rng, world) ?? { x: 0, y: 0 };
  if (kind === "drink") return [{ ...one(world.spots.ale), stay: stay(3000, 2500), act: "drink" }];
  if (kind === "sit") return [{ ...one(world.spots.seat), stay: stay(5000, 4000), act: "sit" }];
  if (kind === "carry")
    return [
      { ...wander(), stay: 800, act: "pick" },
      { ...one(world.spots.cart), stay: 1200, act: "drop", carry: true },
    ];
  return [
    {
      ...wander(),
      stay: kind === "sweep" ? stay(3000, 2500) : stay(1500, 2500),
      act: kind === "sweep" ? "sweep" : null,
    },
  ];
}
/**
 * Two apprentices meet for a chat: face to face between them (on the lane, or in an open cell of
 * the floor), or on the benches. `talk` says whose turn comes first.
 */
export function meetUp(rng: () => number, world: World, a: Point, b: Point): readonly [Step, Step] {
  const stay = Math.round(4000 + rng() * 3000);
  const [seatA, seatB] = world.spots.seat;
  if (seatA && seatB && rng() < 0.5)
    return [
      { ...seatA, stay, act: "sit", talk: 0 },
      { ...seatB, stay, act: "sit", talk: 1 },
    ];
  const at = world.grid ? (pickWander(rng, world) ?? a) : null;
  const y = at?.y ?? world.lane ?? Math.round((a.y + b.y) / 2);
  let mid = at?.x ?? Math.round((a.x + b.x) / 2);
  if (world.range) mid = Math.max(world.range[0] + 6, Math.min(world.range[1] - 6, mid));
  return [
    { x: mid - 5, y, face: 1, stay, act: "chat", talk: 0 },
    { x: mid + 5, y, face: -1, stay, act: "chat", talk: 1 },
  ];
}

/** Steps through the lane: down to it, along it, up to the target (no detour when already on it). */
function viaLane(from: Point, steps: readonly Step[], lane: number): Step[] {
  const out: Step[] = [];
  let at = from;
  for (const step of steps) {
    if (at.x !== step.x) {
      if (at.y !== lane) out.push({ x: at.x, y: lane, carry: step.carry });
      if (step.y !== lane) out.push({ x: step.x, y: lane, carry: step.carry });
    }
    out.push(step);
    at = step;
  }
  return out;
}
/** The steps of a walk in a world: along the strip's lane, or along the room's walkways. */
export function walkVia(world: World, from: Point, steps: readonly Step[]): Step[] {
  if (!world.grid) return world.lane === null ? [...steps] : viaLane(from, steps, world.lane);
  const out: Step[] = [];
  let at = from;
  for (const step of steps) {
    for (const p of gridPath(world.grid, at, step).slice(0, -1))
      out.push({ ...p, carry: step.carry });
    out.push(step);
    at = step;
  }
  return out;
}

export interface Route {
  readonly t0: number;
  readonly from: Point;
  readonly steps: readonly Step[];
  readonly gen: number;
  readonly speed?: number | undefined;
  readonly dir?: number | undefined;
  back?: boolean;
}
export interface RoutePlace extends Point {
  readonly dir: number;
  readonly walking: boolean;
  readonly act: Act | null;
  readonly carry: boolean;
  readonly talk?: number | undefined;
  readonly done: boolean;
}
/**
 * Where a walker is on its route at `now`: walking a leg at `speed`, or staying at a step. dir is
 * where it faces (1 right, -1 left).
 */
export function routeAt(route: Route, now: number, speed = WALK_SPEED): RoutePlace {
  let t = Math.max(0, now - route.t0);
  let from: Point = route.from;
  let dir = route.dir ?? 1;
  for (const step of route.steps) {
    const dx = step.x - from.x;
    const dy = step.y - from.y;
    const walk = Math.hypot(dx, dy) / speed;
    if (dx) dir = Math.sign(dx);
    const carry = Boolean(step.carry);
    if (t < walk)
      return {
        x: from.x + (dx * t) / walk,
        y: from.y + (dy * t) / walk,
        dir,
        walking: true,
        act: null,
        carry,
        done: false,
      };
    t -= walk;
    dir = step.face ?? dir;
    if (t < (step.stay ?? 0))
      return {
        x: step.x,
        y: step.y,
        dir,
        walking: false,
        act: step.act ?? null,
        carry,
        talk: step.talk,
        done: false,
      };
    t -= step.stay ?? 0;
    from = step;
  }
  return { x: from.x, y: from.y, dir, walking: false, act: null, carry: false, done: true };
}
