// The two views: a strip above the composer (side view) and a room behind the chat or the board
// (top-down). Each lays out its floor and paints a cached background plus a per-frame layer.
import {
  CELL,
  cellAt,
  FLOOR_Y,
  LAVA_W,
  slotPlace,
  SOLID,
  standAt,
  STRIP_H,
  stripAnvils,
  stripProps,
  worldOf,
  type Furnace,
  type Rail,
  type RoomPlan,
  type SceneLayout,
  type Zone,
} from "./plan";
import {
  bricks,
  C,
  current,
  door,
  drawAnvil,
  ellipse,
  fire,
  hash,
  lamp,
  lava,
  mark,
  onProp,
  paintProps,
  pipeH,
  pipeV,
  rack,
  rect,
  shelf,
  shield,
  tiles,
  wheel,
  type G,
  type Places,
} from "./paint";

/** Side view, STRIP_H art px tall. Walkers keep to a lane just in front of the floor line. */
export function stripLayout(w: number): SceneLayout {
  const cx = Math.floor(w / 2);
  const props = stripProps(w);
  const anvils = stripAnvils(w);
  const doors = [
    { x: 8, y: FLOOR_Y },
    { x: w - 9, y: FLOOR_Y },
  ];
  return {
    cx,
    anvils,
    doors,
    entries: anvils.map((a, slot) => [doors[slotPlace(slot).side]!, standAt(a)]),
    props,
    wall: [],
    forge: { x0: cx - 8, y0: 19, x1: cx + 8, y1: 36 },
    world: worldOf(props, { lane: FLOOR_Y + 1, range: [18, w - 18] }),
  };
}

export function paintStripBackground(g: G, w: number, lay: SceneLayout) {
  const { cx } = lay;
  rect(g, 0, 0, w, STRIP_H, C.dark);
  (current.theme.wall ?? bricks)(g, 0, 2, w, FLOOR_Y - 9);
  rect(g, 0, FLOOR_Y - 8, w, 1, C.stone);
  mark("ground", 0, FLOOR_Y - 8, w);
  rect(g, 0, FLOOR_Y - 7, w, 9, C.brick);
  for (let x = 3; x < w; x += 7)
    if (hash(x, 9) > 0.6) rect(g, x, FLOOR_Y - 5 + Math.floor(hash(x) * 6), 1, 1, C.stone);
  rect(g, 0, FLOOR_Y + 2, w, 1, C.soot);
  pipeH(g, 0, 4, w);
  door(g, 2, FLOOR_Y - 20);
  door(g, w - 14, FLOOR_Y - 20);
  // Wall decor, mirrored on both halves.
  const L = cx - 34;
  const place = (f: number) => Math.round(18 + (L - 18) * f);
  rack(g, place(0.12), 12);
  lamp(g, place(0.33), 13);
  shield(g, place(0.45), 15, C.red, C.shieldD, C.white);
  lamp(g, place(0.58), 13);
  rack(g, place(0.75), 12, true);
  const R = (f: number) => w - place(f);
  shelf(g, R(0.82), 13);
  lamp(g, R(0.6), 13);
  shield(g, R(0.47), 15, C.blue, C.blueD, C.white);
  lamp(g, R(0.34), 13);
  rack(g, R(0.14) - 12, 12);
  // Furnace with hood and chimney.
  rect(g, cx - 4, 0, 8, 10, C.stone);
  rect(g, cx - 4, 0, 8, 1, C.stone2);
  rect(g, cx - 3, 3, 6, 1, C.dark);
  for (let i = 0; i < 6; i++)
    rect(g, cx - 6 - i * 2, 7 + i, 12 + i * 4, 1, i % 2 ? C.stone : C.stone2);
  mark("ledge", cx - 6, 7, 12);
  bricks(g, cx - 15, 13, 30, FLOOR_Y - 13, 7);
  rect(g, cx - 15, 13, 30, 1, C.stone2);
  rect(g, cx - 16, FLOOR_Y - 1, 32, 2, C.stone);
  rect(g, cx - 8, 20, 16, 16, C.void);
  rect(g, cx - 9, 19, 18, 1, C.stone2);
  // Vertical pipes into the furnace, with valves.
  for (const [px, color] of [
    [cx - 22, C.red],
    [cx + 19, C.steel],
  ] as const) {
    pipeV(g, px, 7, 22);
    const into = px < cx ? px : cx + 15;
    rect(g, into, 29, 7, 1, C.copperL);
    rect(g, into, 30, 7, 1, C.copper);
    rect(g, into, 31, 7, 1, C.copperD);
    wheel(g, px + 1, 13, color);
  }
  rect(g, cx - 1, FLOOR_Y, 2, 3, C.liqL);
  for (const anvil of lay.anvils) drawAnvil(g, anvil.x, anvil.y, false, 0);
  paintProps(g, lay.wall, lay.props);
}

export function paintStripFrame(g: G, w: number, lay: SceneLayout, frame: number, lit: boolean) {
  const { cx } = lay;
  fire(g, cx - 7, 21, 14, 15, frame, lit ? 0.95 : 0.4);
  if (lit)
    for (let i = 0; i < 3; i++)
      if (hash(i, frame) > 0.5)
        rect(g, cx + 9 + i * 2, 22 + Math.floor(hash(frame, i) * 10), 1, 1, C.lavaL);
  rect(g, cx - 1, FLOOR_Y - 2, 2, 5, frame % 2 ? C.liqL : C.liqHot);
  lava(g, 0, FLOOR_Y + 3, w, STRIP_H - FLOOR_Y - 3, frame);
}

export function stripPlaces(w: number, lay: SceneLayout): Places {
  const { cx } = lay;
  return {
    top: 0,
    rail: 1,
    garland: 7,
    base: FLOOR_Y - 9,
    runs: [
      [16, cx - 24],
      [cx + 23, w - 16],
    ],
    sky: { y0: 4, y1: 16 },
    balloons: [
      { x: 8, y: 7 },
      { x: w - 9, y: 7 },
    ],
    floor: [{ x0: 16, x1: w - 16, y0: FLOOR_Y - 6, y1: FLOOR_Y }],
    spots: {
      a: { x: cx - 26, y: FLOOR_Y },
      b: { x: cx + 26, y: FLOOR_Y },
      c: { x: 21, y: FLOOR_Y },
      d: { x: w - 22, y: FLOOR_Y },
    },
  };
}

export const stripClear = (lay: SceneLayout, x: number, y: number) =>
  Math.abs(x - lay.cx) > 18 &&
  lay.anvils.every((a) => Math.abs(x - a.x) > 7 || y < a.y - 7) &&
  !onProp(lay.props, x, y);

function lavaFall(g: G, x: number, y: number, h: number, frame: number) {
  rect(g, x, y, LAVA_W, h, C.mortar);
  rect(g, x + 1, y, 1, h, C.stone);
  rect(g, x + LAVA_W - 2, y, 1, h, C.stone2);
  lava(g, x + 2, y, LAVA_W - 4, h, frame, true);
}
/** The furnace against the middle of the wall, with its pipes, and the molten pool below it. */
function paintFurnace(g: G, f: Furnace, top: number, ft: number) {
  const { cx } = f;
  // Iron flue from the top of the window into the hood.
  rect(g, cx - 4, 0, 8, f.top + 2, C.stone);
  rect(g, cx - 3, 0, 1, f.top + 2, C.iron);
  for (let y = 6; y < f.top; y += 9) rect(g, cx - 5, y, 10, 2, C.stone2);
  // Copper pipes down both sides, with valves, bending into the furnace.
  for (const [px, color] of [
    [cx - 34, C.red],
    [cx + 31, C.steel],
  ] as const) {
    pipeV(g, px, top + 3, f.bottom - top - 9);
    const into = px < cx ? px : cx + 22;
    rect(g, into, f.bottom - 8, 13, 1, C.copperL);
    rect(g, into, f.bottom - 7, 13, 1, C.copper);
    rect(g, into, f.bottom - 6, 13, 1, C.copperD);
    wheel(g, px + 1, ft - 14, color);
  }
  // Brick hood and furnace body.
  for (let i = 0; i < 8; i++)
    rect(g, cx - 12 - i * 1.5, f.top + i, 24 + i * 3, 1, i % 2 ? C.stone : C.stone2);
  mark("ledge", cx - 12, f.top, 24);
  bricks(g, cx - 22, f.top + 8, 44, f.bottom - f.top - 8, 11);
  rect(g, cx - 22, f.top + 8, 44, 1, C.iron);
  rect(g, cx - 24, f.bottom, 48, 2, C.stone2);
  rect(g, cx - 10, f.mouthY - 2, 20, 16, C.stone2);
  rect(g, cx - 8, f.mouthY - 3, 16, 1, C.stone2);
  rect(g, cx - 8, f.mouthY - 1, 16, 14, C.void);
  // Molten channel and the pool's stone rim.
  rect(g, cx - 3, f.bottom + 2, 7, f.poolY - f.bottom - 7, C.stone);
  ellipse(g, cx, f.poolY, 25, 9, C.stone2);
  ellipse(g, cx, f.poolY, 23, 8, C.mortar);
}
/** A rug or mat: a dark edge, its fill and a thin border inside. */
function mat(g: G, { x0, y0, x1, y1 }: Zone, fill: string, line: string) {
  const w = x1 - x0;
  const h = y1 - y0;
  rect(g, x0, y0, w, h, C.copperDD);
  rect(g, x0 + 1, y0 + 1, w - 2, h - 2, fill);
  rect(g, x0 + 2, y0 + 2, w - 4, 1, line);
  rect(g, x0 + 2, y1 - 3, w - 4, 1, line);
  rect(g, x0 + 2, y0 + 2, 1, h - 4, line);
  rect(g, x1 - 3, y0 + 2, 1, h - 4, line);
}
/**
 * What each zone stands on: flagstones round the furnace, floorboards under the tavern, a
 * bordered rug in the nook (the store keeps the tiles).
 */
function paintZone(g: G, z: Zone) {
  if (z.id === "smithy") {
    rect(g, z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0, C.stone);
    for (let y = z.y0; y < z.y1; y += CELL)
      for (let x = z.x0 + ((y / CELL) % 2) * 4; x < z.x1; x += CELL)
        rect(g, x, y, CELL - 1, CELL - 1, hash(x, y) > 0.5 ? C.stone2 : C.stone);
  } else if (z.id === "tavern") mat(g, z, C.woodD, C.wood);
  else if (z.id === "nook") mat(g, z, C.shieldD, C.copperD);
}
function paintRail(g: G, { x, y, w }: Rail) {
  for (let sx = x + 1; sx < x + w; sx += 4) rect(g, sx, y - 2, 2, 3, C.woodD);
  rect(g, x, y - 2, w, 1, C.iron);
  rect(g, x, y, w, 1, C.iron);
  rect(g, x, y - 3, 1, 4, C.wood);
}

export function paintRoomBackground(g: G, w: number, h: number, top: number, plan: RoomPlan) {
  const { ft, zones, rails, anvils, doors } = plan;
  const doorX = doors[0]!.x - 6;
  rect(g, 0, 0, w, h, C.mortar);
  (current.theme.floor ?? tiles)(g, ft, w, h);
  for (const z of zones) paintZone(g, z);
  for (const r of rails) paintRail(g, r);
  // Top wall, from the window's top down to the floor.
  (current.theme.wall ?? bricks)(g, 0, 0, w, ft, 3);
  rect(g, 0, ft - 3, w, 1, C.stone2);
  rect(g, 0, ft - 2, w, 2, C.stone);
  mark("ledge", 0, ft - 3, w);
  pipeH(g, 0, top + 3, w);
  door(g, doorX, ft - 22, 22);
  rack(g, doorX + 22, top + 9, true);
  lamp(g, doorX + 42, top + 10);
  shield(g, doorX + 56, top + 14, C.red, C.shieldD, C.white);
  lamp(g, w - doorX - 44, top + 10);
  shield(g, w - doorX - 58, top + 14, C.blue, C.blueD, C.white);
  rack(g, w - doorX - 36, top + 9);
  shelf(g, w - doorX - 16, top + 12);
  // Spout feeding the left lava fall.
  rect(g, 1, ft - 9, LAVA_W + 2, 4, C.copper);
  rect(g, 1, ft - 9, LAVA_W + 2, 1, C.copperL);
  rect(g, 1, ft - 6, LAVA_W + 2, 1, C.copperDD);
  paintFurnace(g, plan.furnace, top, ft);
  for (const anvil of anvils) drawAnvil(g, anvil.x, anvil.y, false, 0);
  paintProps(g, plan.wall, plan.props);
}

export function paintRoomFrame(
  g: G,
  w: number,
  h: number,
  top: number,
  plan: RoomPlan,
  frame: number,
  lit: boolean,
) {
  const { ft, furnace: f } = plan;
  lavaFall(g, 2, ft - 5, h - ft + 5, frame);
  lavaFall(g, w - LAVA_W - 2, top, h - top, frame + 7);
  fire(g, f.cx - 8, f.mouthY, 16, 13, frame, lit ? 1 : 0.45);
  rect(g, f.cx - 1, f.bottom, 3, f.poolY - f.bottom - 6, frame % 2 ? C.liqL : C.liqHot);
  ellipse(g, f.cx, f.poolY, 21, 7, (x, y) => {
    const v = hash(Math.floor((x + frame) / 2), Math.floor((y - frame) / 2));
    return (x - f.cx) % 5 === 0 ? C.liqLine : v > 0.8 ? C.liqHot : v > 0.4 ? C.liqL : C.liq;
  });
}

export function roomPlaces(w: number, h: number, top: number, plan: RoomPlan): Places {
  const { cx, ft, spots } = plan;
  const doorX = plan.doors[0]!.x - 6;
  return {
    top,
    rail: top + 1,
    garland: top + 6,
    base: ft - 4,
    runs: [
      [doorX + 14, cx - 37],
      [cx + 35, w - LAVA_W - 4],
    ],
    sky: { y0: top + 4, y1: Math.min(h - 10, ft + 40) },
    balloons: [
      { x: cx - 52, y: top + 6 },
      { x: cx + 72, y: top + 6 },
    ],
    floor: [{ x0: LAVA_W + 4, x1: w - LAVA_W - 4, y0: ft + 4, y1: h - 4 }],
    spots,
  };
}

export const roomClear = (plan: RoomPlan, x: number, y: number) =>
  plan.grid.cols > 0 &&
  plan.grid.cells[cellAt(plan.grid, { x, y })] !== SOLID &&
  !onProp(plan.props, x, y);
