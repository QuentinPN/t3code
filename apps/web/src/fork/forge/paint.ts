// The forge's pixel art: palette, drawing primitives, furniture, dwarves and the cat. Ported from
// the injected extension; the art data is kept as it was.
import type { Point, Prop, PropId, SpotKey } from "./plan";

export type G = CanvasRenderingContext2D;

// The classic look. A theme is a delta over it, composed into C (and PAL) on each look change,
// so all the drawing reads the current colours.
const BASE = {
  void: "#0b090f",
  dark: "#120e17",
  brick: "#1e1a25",
  brick2: "#282430",
  mortar: "#120e17",
  stone: "#36313f",
  stone2: "#4d4958",
  iron: "#6f6d7f",
  steel: "#bab5ba",
  white: "#e9e6ea",
  lava: "#e96f25",
  lavaD: "#c63d0a",
  lavaL: "#f7a549",
  yellow: "#f5d020",
  ember: "#ffd27a",
  copper: "#ca844f",
  copperL: "#f7a549",
  copperD: "#a15d35",
  copperDD: "#773b24",
  wood: "#773b24",
  woodD: "#4f2a28",
  soot: "#34140c",
  red: "#931410",
  blue: "#3b6fd0",
  blueD: "#264a94",
  skin: "#e8b48a",
  eye: "#120e17",
  shieldD: "#6a0e0b",
  tile: "#2c2835",
  grout: "#312c3a",
};
// Keys a theme may leave out: they follow another key. The lava/flame keys colour the fire,
// embers and hot metal; the liq keys colour the channel, the pool and the falls.
const FOLLOW = {
  flame: "yellow",
  liq: "lava",
  liqL: "lavaL",
  liqD: "lavaD",
  liqHot: "yellow",
  liqLine: "soot",
  neonA: "blue",
  neonB: "red",
} as const;
export type ColorKey = keyof typeof BASE | keyof typeof FOLLOW;
export type Palette = Partial<Record<ColorKey, string>>;

export const C: Record<ColorKey, string> = {
  ...BASE,
  flame: BASE.yellow,
  liq: BASE.lava,
  liqL: BASE.lavaL,
  liqD: BASE.lavaD,
  liqHot: BASE.yellow,
  liqLine: BASE.soot,
  neonA: BASE.blue,
  neonB: BASE.red,
};
const PAL: Record<string, string> = {};

// Beard colours shared by the looks of every theme.
export const BEARD = {
  white: BASE.white,
  rust: "#c0632b",
  tan: "#8a5a34",
  steel: BASE.steel,
  amber: BASE.lavaL,
  brown: BASE.woodD,
};
/** Tunic, tunic shade, beard per dwarf; every theme has six. */
export type Looks = ReadonlyArray<readonly [string, string, string]>;
export const BASE_LOOKS: Looks = [
  ["#3b6fd0", "#264a94", BEARD.white],
  ["#e96f25", "#c63d0a", BEARD.rust],
  ["#3e8a4a", "#2a5e33", BEARD.tan],
  ["#8a2a3a", "#5e1a26", BEARD.steel],
  ["#c63d0a", "#931410", BEARD.amber],
  ["#5a4a9a", "#3d3270", "#6f6d7f"],
];

// Facing the viewer, 10 x 15. H helmet, h helmet shine, s skin, e eye, B beard, T tunic, t shade,
// L belt, y buckle, P trousers, K boots. Headgear replaces rows 0-2 and may stack rows above.
export const DWARF = [
  "...hhhh...",
  "..hHHHHH..",
  ".HHHHHHHH.",
  "..ssssss..",
  "..sesses..",
  ".BBssssBB.",
  ".BBBBBBBB.",
  ".TBBBBBBT.",
  "TTTBBBBTTt",
  "TTTTBBTTtt",
  "sTTTTTTTts",
  "sTLLyyLLts",
  "..PPPPPP..",
  "..PP..PP..",
  ".KKK..KKK.",
];
const STEP = [".PPP..PP..", "..PP..KKK.", ".KKK......"]; // last three rows while walking
const SIT = ["..PPPPPP..", "..K....K.."]; // legs hanging from a bench
const ANVIL = [
  "hhhhhhhhhhh.",
  "IIIIIIIIIIII",
  ".ddIIIIIdd..",
  "....IIII....",
  "...dIIIId...",
  "..dddddddd..",
];

export interface Mark {
  readonly x: number;
  readonly y: number;
  readonly w: number;
}
export interface Marks {
  readonly ledge: Mark[];
  readonly ground: Mark[];
  readonly lamp: Mark[];
  readonly shield: Mark[];
  readonly valve: Mark[];
  readonly torch: Mark[];
}
export const emptyMarks = (): Marks => ({
  ledge: [],
  ground: [],
  lamp: [],
  shield: [],
  valve: [],
  torch: [],
});

/** Where theme, season and event decor goes. */
export interface Places {
  readonly top: number;
  readonly rail: number;
  readonly garland: number;
  readonly base: number;
  readonly runs: ReadonlyArray<readonly [number, number]>;
  readonly sky: { readonly y0: number; readonly y1: number };
  readonly balloons: readonly Point[];
  readonly floor: ReadonlyArray<{
    readonly x0: number;
    readonly x1: number;
    readonly y0: number;
    readonly y1: number;
  }>;
  /** a and b beside the furnace (events), c and d inside the doors (theme props). */
  readonly spots: Readonly<Record<SpotKey, Point>>;
}
/** What a theme, season or event layer draws on. */
export interface ArtScene {
  readonly kind: "strip" | "room";
  readonly w: number;
  readonly h: number;
  readonly places: Places;
  readonly marks: Marks;
  /** Open floor: no piece, no anvil, no event spot. */
  readonly clearAt: (x: number, y: number) => boolean;
}
export interface Layer {
  readonly bg?: (g: G, scene: ArtScene) => void;
  readonly frame?: (g: G, scene: ArtScene, t: number) => void;
  readonly fx?: (g: G, scene: ArtScene, t: number) => void;
}
export interface Head {
  readonly rows: readonly string[];
  readonly pal?: Readonly<Record<string, string>>;
}
export interface ThemeArt extends Layer {
  readonly palette?: Palette;
  readonly looks?: Looks;
  readonly wall?: (g: G, x0: number, y0: number, w: number, h: number, seed?: number) => void;
  readonly floor?: (g: G, y0: number, w: number, h: number) => void;
  readonly head?: Head;
  readonly face?: Readonly<Record<number, string>>;
  readonly pal?: Readonly<Record<string, string>>;
  readonly lamp?: (g: G, x: number, y: number) => void;
  readonly shield?: (
    g: G,
    cx: number,
    cy: number,
    color: string,
    dark: string,
    sign: string,
  ) => void;
}

/** The look being drawn, composed by `applyLook`. */
export const current: {
  theme: ThemeArt;
  looks: Looks;
  layers: readonly Layer[];
  dwarfRows: readonly string[];
  /** Rows of headgear above the body's top. */
  lift: number;
  headPal: Readonly<Record<string, string>>;
} = { theme: {}, looks: BASE_LOOKS, layers: [], dwarfRows: DWARF, lift: 0, headPal: {} };

export function compose(theme: ThemeArt) {
  const colors: Palette & typeof BASE = { ...BASE, ...theme.palette };
  for (const [key, from] of Object.entries(FOLLOW) as Array<
    [keyof typeof FOLLOW, keyof typeof BASE]
  >)
    colors[key] ??= colors[from];
  Object.assign(C, colors);
  Object.assign(PAL, {
    h: C.steel,
    H: C.iron,
    I: C.iron,
    d: C.stone2,
    s: C.skin,
    e: C.eye,
    L: C.woodD,
    y: C.yellow,
    P: C.stone,
    K: C.dark,
    w: C.wood,
    o: C.copperD,
  });
  current.looks = theme.looks ?? BASE_LOOKS;
}
compose({});

/** A dwarf's tunic, shade and beard; an index into the current theme's looks. */
export const lookAt = (i: number) => current.looks[i] ?? current.looks[0] ?? BASE_LOOKS[0]!;

export const hash = (a: number, b = 0) => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const mod = (a: number, n: number) => ((a % n) + n) % n;

export function rect(g: G, x: number, y: number, w: number, h: number, color: string) {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}
export function sprite(
  g: G,
  rows: readonly string[],
  x: number,
  y: number,
  pal: Readonly<Record<string, string>>,
  flip = false,
) {
  const width = rows[0]?.length ?? 0;
  rows.forEach((row, r) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row.charAt(i);
      const color = ch === "." ? null : (pal[ch] ?? PAL[ch]);
      if (color) rect(g, x + (flip ? width - 1 - i : i), y + r, 1, 1, color);
    }
  });
}
/** Filled ellipse, row by row; color may be a function of (x, y). */
export function ellipse(
  g: G,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string | ((x: number, y: number) => string),
) {
  for (let dy = -ry; dy <= ry; dy++) {
    const half = Math.round(rx * Math.sqrt(1 - (dy * dy) / (ry * ry)));
    if (typeof color === "string") rect(g, cx - half, cy + dy, half * 2 + 1, 1, color);
    else for (let x = cx - half; x <= cx + half; x++) rect(g, x, cy + dy, 1, 1, color(x, cy + dy));
  }
}

// While a background paints, props note where they are, so seasons and events can dress them
// (snow on ledges) and themes can animate them (gears, flames) per frame.
let marking: Marks | null = null;
export function markInto(marks: Marks, paint: () => void) {
  marking = marks;
  paint();
  marking = null;
}
export const mark = (kind: keyof Marks, x: number, y: number, w = 1) => {
  marking?.[kind].push({ x, y, w });
};

/** Dark bricks, tiled, never stretched. */
export function bricks(
  g: G,
  x0: number,
  y0: number,
  w: number,
  h: number,
  seed = 0,
  bw = 14,
  bh = 6,
) {
  rect(g, x0, y0, w, h, C.mortar);
  for (let row = 0; row * bh < h; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let bx = -off; bx < w; bx += bw) {
      const x = Math.max(bx, 0);
      const width = Math.min(bx + bw - 1, w) - x;
      const height = Math.min(bh - 1, h - row * bh);
      if (width <= 0 || height <= 0) continue;
      const shade = hash(bx + seed, row) > 0.7 ? C.brick2 : C.brick;
      rect(g, x0 + x, y0 + row * bh, width, height, shade);
      rect(g, x0 + x, y0 + row * bh, width, 1, hash(row, bx) > 0.5 ? C.brick2 : C.stone);
    }
  }
}
/** Riveted plates (futurist metal, steampunk brass). */
export function panels(g: G, x0: number, y0: number, w: number, h: number) {
  rect(g, x0, y0, w, h, C.mortar);
  for (let row = 0; row * 10 < h; row++)
    for (let px = row % 2 ? -8 : 0; px < w; px += 16) {
      const x = Math.max(px, 0);
      const width = Math.min(px + 15, w) - x;
      const height = Math.min(9, h - row * 10);
      if (width <= 0 || height <= 0) continue;
      rect(g, x0 + x, y0 + row * 10, width, height, hash(px, row) > 0.6 ? C.brick2 : C.brick);
      rect(g, x0 + x, y0 + row * 10, width, 1, C.stone);
      if (width > 4 && height > 4)
        for (const rx of [x + 1, x + width - 2])
          rect(g, x0 + rx, y0 + row * 10 + 2, 1, 1, C.copperL);
    }
}
/** Wooden planks with nails (a ship's hold). */
export function planks(g: G, x0: number, y0: number, w: number, h: number) {
  rect(g, x0, y0, w, h, C.mortar);
  for (let row = 0; row * 4 < h; row++)
    for (let px = -Math.floor(hash(row, 5) * 28); px < w; px += 28) {
      const x = Math.max(px, 0);
      const width = Math.min(px + 27, w) - x;
      if (width <= 0) continue;
      rect(
        g,
        x0 + x,
        y0 + row * 4,
        width,
        Math.min(3, h - row * 4),
        hash(px, row) > 0.5 ? C.brick2 : C.brick,
      );
      rect(g, x0 + x, y0 + row * 4, width, 1, C.stone);
      if (width > 3) rect(g, x0 + x + 1, y0 + row * 4 + 1, 1, 1, C.stone2);
    }
}
/** The room's floor: tiles with dark grout and a few cracks. */
export function tiles(g: G, y0: number, w: number, h: number) {
  for (let ty = y0; ty < h; ty += 16)
    for (let tx = 0; tx < w; tx += 16) {
      rect(g, tx, ty, 15, 15, hash(tx, ty) > 0.55 ? C.brick2 : C.tile);
      rect(g, tx, ty, 15, 1, C.stone);
      rect(g, tx, ty, 1, 15, C.grout);
      if (hash(ty, tx) > 0.6) {
        let cx = tx + 3 + Math.floor(hash(tx, 1) * 9);
        let cy = ty + 3 + Math.floor(hash(ty, 2) * 6);
        for (let i = 0; i < 6; i++) {
          rect(g, cx, cy, 1, 1, C.mortar);
          cx += hash(tx + i, ty) > 0.4 ? 1 : 0;
          cy += hash(ty + i, tx) > 0.3 ? 1 : 0;
        }
      }
    }
}
export function pipeH(g: G, x: number, y: number, w: number) {
  mark("ledge", x, y, w);
  rect(g, x, y, w, 1, C.copperL);
  rect(g, x, y + 1, w, 1, C.copper);
  rect(g, x, y + 2, w, 1, C.copperD);
  for (let fx = x + 10; fx < x + w - 2; fx += 22) {
    rect(g, fx, y - 1, 2, 5, C.copperDD);
    rect(g, fx, y - 1, 2, 1, C.copper);
  }
}
export function pipeV(g: G, x: number, y: number, h: number) {
  rect(g, x, y, 1, h, C.copperL);
  rect(g, x + 1, y, 1, h, C.copper);
  rect(g, x + 2, y, 1, h, C.copperD);
}
export function wheel(g: G, cx: number, cy: number, color: string) {
  mark("valve", cx, cy);
  rect(g, cx - 1, cy - 2, 3, 1, color);
  rect(g, cx - 1, cy + 2, 3, 1, color);
  rect(g, cx - 2, cy - 1, 1, 3, color);
  rect(g, cx + 2, cy - 1, 1, 3, color);
  rect(g, cx, cy, 1, 1, C.dark);
}
export function door(g: G, x: number, y: number, h = 20) {
  mark("ledge", x + 2, y, 8);
  rect(g, x, y + 3, 12, h - 3, C.iron);
  rect(g, x + 1, y + 1, 10, 3, C.iron);
  rect(g, x + 2, y, 8, 1, C.steel);
  rect(g, x + 5, y - 1, 3, 2, C.white);
  rect(g, x + 1, y + 4, 1, h - 4, C.steel);
  rect(g, x + 2, y + 3, 8, h - 3, C.void);
  rect(g, x + 3, y + 2, 6, 1, C.void);
}
/** Wall props a theme can swap: shield and lamp. */
export function shield(g: G, cx: number, cy: number, color: string, dark: string, sign: string) {
  mark("shield", cx, cy);
  (current.theme.shield ?? heater)(g, cx, cy, color, dark, sign);
}
function heater(g: G, cx: number, cy: number, color: string, dark: string, sign: string) {
  rect(g, cx - 2, cy - 3, 5, 7, color);
  rect(g, cx - 3, cy - 2, 7, 5, color);
  rect(g, cx - 3, cy + 1, 7, 2, dark);
  rect(g, cx - 2, cy + 3, 5, 1, dark);
  rect(g, cx, cy - 1, 1, 3, sign);
  rect(g, cx - 1, cy, 3, 1, sign);
}
export function lamp(g: G, x: number, y: number) {
  mark("lamp", x, y);
  (current.theme.lamp ?? oilLamp)(g, x, y);
}
function oilLamp(g: G, x: number, y: number) {
  rect(g, x, y, 2, 2, C.yellow);
  rect(g, x, y + 2, 2, 1, C.copperD);
}
export function rack(g: G, x: number, y: number, swords = false) {
  mark("ledge", x, y, 13);
  rect(g, x, y, 13, 1, C.wood);
  for (let i = 0; i < 4; i++) {
    const tx = x + 1 + i * 3;
    if (swords) {
      rect(g, tx, y + 1, 1, 7, C.steel);
      rect(g, tx - 1, y + 2, 3, 1, C.copperD);
    } else if (i % 2) {
      rect(g, tx, y + 1, 1, 5, C.wood);
      rect(g, tx - 1, y + 5, 3, 2, C.iron);
    } else {
      rect(g, tx, y + 1, 1, 6, C.iron);
      rect(g, tx + 1, y + 1, 1, 4, C.steel);
    }
  }
}
export function shelf(g: G, x: number, y: number) {
  mark("ledge", x + 1, y, 4);
  mark("ledge", x + 7, y, 4);
  rect(g, x, y + 3, 12, 1, C.wood);
  rect(g, x + 1, y, 4, 3, C.iron);
  rect(g, x + 2, y, 2, 1, C.steel);
  rect(g, x + 7, y, 4, 3, C.copper);
  rect(g, x + 8, y, 2, 1, C.copperL);
}
/** The molten channel; or plasma, or sea water, by the liq keys. */
export function lava(
  g: G,
  x0: number,
  y0: number,
  w: number,
  h: number,
  frame: number,
  vertical = false,
) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = vertical
        ? hash(Math.floor((y0 + y - frame * 2) / 3), x)
        : hash(Math.floor((x0 + x + frame) / 3), y);
      const edge = vertical ? x === 0 || x === w - 1 : y === 0;
      rect(g, x0 + x, y0 + y, 1, 1, edge ? C.liqD : v > 0.8 ? C.liqHot : v > 0.45 ? C.liqL : C.liq);
    }
}
export function fire(
  g: G,
  x0: number,
  y0: number,
  w: number,
  h: number,
  frame: number,
  strength: number,
) {
  for (let x = 0; x < w; x++) {
    const tall = Math.round(h * strength * (0.55 + 0.45 * hash(x, frame)));
    for (let y = 0; y < tall; y++) {
      const k = y / Math.max(tall, 1);
      rect(
        g,
        x0 + x,
        y0 + h - 1 - y,
        1,
        1,
        k < 0.3 ? C.flame : k < 0.6 ? C.lavaL : k < 0.85 ? C.lava : C.lavaD,
      );
    }
  }
}
/** Hammer pose 0 raised, 1 mid, 2 struck. (hx, hy) is the hand. */
function hammer(g: G, hx: number, hy: number, pose: number, dir: number) {
  if (pose === 0) {
    rect(g, hx, hy - 7, 1, 7, C.wood);
    rect(g, hx - 1, hy - 9, 4, 3, C.iron);
    rect(g, hx - 1, hy - 9, 4, 1, C.steel);
  } else if (pose === 1) {
    for (let i = 0; i < 5; i++) rect(g, hx + dir * i, hy - i, 1, 1, C.wood);
    rect(g, hx + dir * 4 - 1, hy - 7, 3, 3, C.iron);
    rect(g, hx + dir * 4 - 1, hy - 7, 3, 1, C.steel);
  } else {
    rect(g, dir > 0 ? hx : hx - 4, hy, 5, 1, C.wood);
    rect(g, hx + dir * 5 - 1, hy - 2, 3, 3, C.iron);
    rect(g, hx + dir * 5 - 1, hy - 2, 3, 1, C.steel);
  }
}
// Speech bubble icons, 5 x 5: "!" when an agent needs you, the rest for chats and reactions.
const ICONS = {
  bang: ["..r..", "..r..", "..r..", ".....", "..r.."],
  mug: ["fff..", "yyyy.", "yyy.y", "yyyy.", "yyy.."],
  heart: [".r.r.", "rrrrr", "rrrrr", ".rrr.", "..r.."],
  gem: ["..b..", ".bbb.", "bbbbb", ".bbb.", "..b.."],
  hammer: ["sss..", "sss..", ".w...", "..w..", "...w."],
  note: ["..kk.", "..k.k", "..k..", "kkk..", "kk..."],
  ask: [".kkk.", "...k.", "..k..", ".....", "..k.."],
};
export type Icon = keyof typeof ICONS;
export const CHAT_ICONS: readonly Icon[] = ["mug", "hammer", "gem", "heart", "note", "ask"];
function bubble(g: G, x: number, y: number, icon: Icon) {
  rect(g, x, y, 7, 9, C.dark);
  rect(g, x + 1, y + 1, 5, 7, C.white);
  sprite(g, ICONS[icon], x + 1, y + 2, {
    r: C.red,
    y: C.copperL,
    f: C.steel,
    b: C.blue,
    s: C.iron,
    w: C.wood,
    k: C.dark,
  });
  rect(g, x + 2, y + 9, 2, 1, C.dark);
}

// Side-view props with their feet on the row from (p.x, p.y), p.w wide, in the look's colours.
// Their tops are ledges, so snow and ivy dress them too.

export const STEAM = "#d8d4cc";
export const STEAM_D = "#8a8580"; // steam thinning out

/** An upright, hooped barrel centred on x (the pirate hold's and the ale station's). */
export function barrel(g: G, x: number, y: number) {
  rect(g, x - 4, y - 8, 8, 8, C.wood);
  rect(g, x - 3, y - 9, 6, 1, C.woodD);
  rect(g, x - 4, y - 7, 8, 1, C.iron);
  rect(g, x - 4, y - 3, 8, 1, C.iron);
  rect(g, x - 2, y - 6, 1, 3, C.copper);
}
function mug(g: G, x: number, y: number) {
  rect(g, x, y, 2, 3, C.copperL);
  rect(g, x, y, 2, 1, C.white);
  rect(g, x + 2, y + 1, 1, 1, C.copperD);
}
function ingot(g: G, x: number, y: number, color: string, light: string) {
  rect(g, x, y, 3, 2, color);
  rect(g, x, y, 3, 1, light);
}
function crate(g: G, x: number, y: number, size = 12) {
  rect(g, x, y, size, size - 2, C.copperD);
  rect(g, x, y, size, 1, C.copper);
  rect(g, x, y + Math.floor(size / 2) - 1, size, 1, C.wood);
  rect(g, x, y, 1, size - 2, C.wood);
  rect(g, x + size - 1, y, 1, size - 2, C.wood);
  rect(g, x, y + size - 2, size, 1, C.woodD);
}

const PROP_ART: Partial<Record<PropId, (g: G, p: Prop) => void>> = {
  // The barrel on a cradle, its tap dripping, and a stool with a mug.
  ale(g, { x, y }) {
    rect(g, x, y - 2, 10, 2, C.woodD);
    barrel(g, x + 5, y - 2);
    mark("ledge", x + 2, y - 11, 6);
    rect(g, x + 9, y - 6, 1, 1, C.steel);
    rect(g, x + 9, y - 4, 1, 1, C.copperL);
    rect(g, x + 10, y - 4, 4, 1, C.wood);
    rect(g, x + 10, y - 3, 1, 3, C.woodD);
    rect(g, x + 13, y - 3, 1, 3, C.woodD);
    mug(g, x + 11, y - 7);
  },
  // The cat's basket.
  rug(g, { x, y }) {
    rect(g, x, y - 3, 10, 3, C.copperD);
    rect(g, x, y - 3, 10, 1, C.copper);
    rect(g, x + 2, y - 3, 6, 1, C.shieldD);
  },
  // A table with benches at both ends, mugs and a plate.
  table(g, { x, y, w }) {
    for (const bx of [x, x + w - 4]) {
      rect(g, bx, y - 4, 4, 1, C.wood);
      rect(g, bx + 1, y - 3, 1, 3, C.woodD);
      rect(g, bx + 2, y - 3, 1, 3, C.woodD);
    }
    rect(g, x + 4, y - 7, w - 8, 2, C.wood);
    rect(g, x + 4, y - 7, w - 8, 1, C.copperD);
    mark("ledge", x + 4, y - 7, w - 8);
    rect(g, x + 5, y - 5, 1, 5, C.woodD);
    rect(g, x + w - 6, y - 5, 1, 5, C.woodD);
    for (let mx = x + 6; mx < x + w - 10; mx += 10) mug(g, mx, y - 10);
    rect(g, x + w - 9, y - 8, 3, 1, C.steel);
    rect(g, x + w - 9, y - 9, 2, 1, C.copperL);
  },
  // The tavern's long table, seen a little from above: a bench behind it and one in front, mugs
  // and plates along its top.
  feast(g, { x, y, w }) {
    for (const by of [y - 14, y - 2]) {
      rect(g, x + 2, by, w - 4, 2, C.wood);
      rect(g, x + 2, by, w - 4, 1, C.copperD);
      rect(g, x + 3, by + 2, 1, 1, C.woodD);
      rect(g, x + w - 4, by + 2, 1, 1, C.woodD);
    }
    rect(g, x, y - 11, w, 6, C.wood);
    rect(g, x, y - 11, w, 1, C.copperD);
    rect(g, x, y - 5, w, 1, C.woodD);
    rect(g, x + 1, y - 4, 1, 2, C.woodD);
    rect(g, x + w - 2, y - 4, 1, 2, C.woodD);
    mark("ledge", x, y - 11, w);
    for (let mx = x + 3, i = 0; mx < x + w - 4; mx += 7, i++) {
      if (i % 2) {
        rect(g, mx, y - 9, 4, 2, C.steel);
        rect(g, mx + 1, y - 9, 2, 1, C.copperL);
      } else mug(g, mx, y - 10);
    }
  },
  // A keg standing on end, and crates stacked two and one.
  keg(g, { x, y }) {
    rect(g, x, y - 1, 10, 1, C.woodD);
    barrel(g, x + 5, y - 1);
    mark("ledge", x + 2, y - 10, 6);
  },
  crates(g, { x, y }) {
    crate(g, x, y - 10, 10);
    crate(g, x + 10, y - 10, 10);
    crate(g, x + 5, y - 18, 9);
    mark("ledge", x + 5, y - 18, 9);
  },
  // The nook's fire pit (its flames are drawn per frame) and a bench.
  firepit(g, { x, y }) {
    ellipse(g, x + 7, y - 3, 7, 3, C.stone2);
    ellipse(g, x + 7, y - 3, 5, 2, C.dark);
    rect(g, x + 3, y - 4, 8, 1, C.woodD);
    rect(g, x + 4, y - 3, 6, 1, C.wood);
  },
  bench(g, { x, y }) {
    rect(g, x, y - 4, 12, 2, C.wood);
    rect(g, x, y - 4, 12, 1, C.copperD);
    rect(g, x + 1, y - 2, 1, 2, C.woodD);
    rect(g, x + 10, y - 2, 1, 2, C.woodD);
    mark("ledge", x, y - 4, 12);
  },
  // The grindstone on its frame, and a chest with a gold lock.
  grind(g, { x, y }) {
    const gx = x + 8;
    rect(g, gx - 8, y - 9, 2, 9, C.wood);
    rect(g, gx + 6, y - 9, 2, 9, C.wood);
    rect(g, gx - 4, y - 12, 8, 10, C.iron);
    rect(g, gx - 5, y - 10, 10, 6, C.iron);
    rect(g, gx - 3, y - 11, 4, 2, C.steel);
    rect(g, gx - 1, y - 8, 2, 2, C.dark);
    rect(g, gx - 8, y, 16, 1, C.mortar);
  },
  chest(g, { x, y }) {
    rect(g, x, y - 11, 16, 11, C.wood);
    rect(g, x, y - 11, 16, 4, C.blueD);
    rect(g, x, y - 11, 16, 1, C.blue);
    rect(g, x, y - 7, 16, 1, C.iron);
    rect(g, x, y - 11, 1, 11, C.iron);
    rect(g, x + 15, y - 11, 1, 11, C.iron);
    rect(g, x + 7, y - 7, 2, 3, C.yellow);
    mark("ledge", x, y - 11, 16);
  },
  // A shield hung on the wall, red or blue.
  shield(g, { x, y }) {
    const [color, dark] = x % 2 ? [C.red, C.shieldD] : [C.blue, C.blueD];
    shield(g, x + 3, y - 3, color, dark, C.white);
  },
  // An ore cart on its rail, heaped with ore and a fleck of gold.
  cart(g, { x, y }) {
    rect(g, x, y - 1, 14, 1, C.iron);
    rect(g, x + 1, y - 8, 12, 5, C.iron);
    rect(g, x + 1, y - 8, 12, 1, C.steel);
    rect(g, x + 2, y - 6, 10, 1, C.stone);
    for (const wx of [x + 2, x + 9]) {
      rect(g, wx, y - 3, 3, 2, C.dark);
      rect(g, wx + 1, y - 3, 1, 1, C.steel);
    }
    rect(g, x + 2, y - 10, 4, 2, C.stone2);
    rect(g, x + 6, y - 11, 4, 3, C.stone);
    rect(g, x + 9, y - 10, 3, 2, C.stone2);
    rect(g, x + 7, y - 10, 1, 1, C.yellow);
    rect(g, x + 3, y - 9, 1, 1, C.copperL);
    mark("ledge", x + 2, y - 11, 10);
  },
  // Shelves of gold, silver and copper ingots.
  ingots(g, { x, y }) {
    rect(g, x, y - 14, 1, 14, C.wood);
    rect(g, x + 11, y - 14, 1, 14, C.wood);
    for (const sy of [y - 14, y - 9, y - 4]) rect(g, x, sy, 12, 1, C.woodD);
    mark("ledge", x, y - 14, 12);
    ingot(g, x + 2, y - 11, C.yellow, C.ember);
    ingot(g, x + 6, y - 11, C.yellow, C.ember);
    ingot(g, x + 2, y - 6, C.steel, C.white);
    ingot(g, x + 6, y - 6, C.copper, C.copperL);
  },
  // The quench trough; its water ripples per frame.
  quench(g, { x, y }) {
    rect(g, x, y - 6, 14, 6, C.woodD);
    rect(g, x, y - 6, 14, 1, C.wood);
    rect(g, x + 1, y - 5, 12, 2, C.blueD);
    rect(g, x + 1, y - 5, 12, 1, C.blue);
    for (const hx of [x + 3, x + 10]) rect(g, hx, y - 3, 1, 3, C.iron);
    mark("ledge", x, y - 6, 14);
  },
  // A weapon stand: the wall rack on two legs.
  weapons(g, { x, y }) {
    rect(g, x, y - 14, 1, 14, C.woodD);
    rect(g, x + 12, y - 14, 1, 14, C.woodD);
    rect(g, x, y - 1, 13, 1, C.wood);
    rack(g, x, y - 13, x % 2 === 0);
  },
  // Wall banners, red or blue, with the forge's anvil.
  banner(g, { x, y, h }) {
    const top = y - h;
    const [color, dark] = x % 2 ? [C.red, C.shieldD] : [C.blue, C.blueD];
    rect(g, x, top, 8, 1, C.iron);
    mark("ledge", x, top, 8);
    rect(g, x + 1, top + 1, 6, 9, color);
    rect(g, x + 6, top + 1, 1, 9, dark);
    rect(g, x + 1, top + 10, 2, 1, color);
    rect(g, x + 5, top + 10, 2, 1, dark);
    rect(g, x + 1, top + 11, 1, 1, color);
    rect(g, x + 6, top + 11, 1, 1, dark);
    rect(g, x + 2, top + 4, 4, 1, C.yellow);
    rect(g, x + 3, top + 5, 2, 1, C.yellow);
    rect(g, x + 2, top + 6, 4, 1, C.yellow);
  },
  // A wall torch; its flame is drawn per frame from the torch mark.
  torch(g, { x, y }) {
    rect(g, x + 2, y - 6, 2, 5, C.wood);
    rect(g, x + 1, y - 7, 4, 1, C.iron);
    rect(g, x + 2, y - 2, 2, 1, C.iron);
    rect(g, x + 2, y - 1, 1, 1, C.iron);
    mark("torch", x + 1, y - 7);
  },
};
// The moving parts: bellows pumping while the forge is lit, ripples and steam on the trough, the
// nook's fire.
const PROP_FRAME: Partial<Record<PropId, (g: G, p: Prop, frame: number, lit: boolean) => void>> = {
  firepit(g, { x, y }, frame) {
    fire(g, x + 4, y - 9, 6, 6, frame + x, 0.8);
  },
  bellows(g, { x, y }, frame, lit) {
    const open = lit ? (frame % 8 < 4 ? 3 : 1) : 2;
    rect(g, x, y - 2, 9, 2, C.wood);
    rect(g, x + 1, y - 2 - open, 7, open, C.copperD);
    rect(g, x, y - 3 - open, 9, 1, C.wood);
    rect(g, x, y - 4 - open, 2, 1, C.woodD);
    rect(g, x + 9, y - 2, 3, 1, C.iron);
  },
  quench(g, { x, y }, frame) {
    rect(g, x + 1 + mod(frame, 11), y - 5, 2, 1, C.white);
    const p = mod(frame + x, 30);
    if (p < 8)
      rect(
        g,
        x + 5 + Math.round(Math.sin(p / 2)),
        y - 7 - Math.floor(p / 2),
        2,
        1,
        p > 4 ? STEAM_D : STEAM,
      );
  },
};
export function paintProps(g: G, wall: readonly Prop[], props: readonly Prop[]) {
  for (const p of [...wall, ...props]) PROP_ART[p.id]?.(g, p);
}
export function propFrames(
  g: G,
  props: readonly Prop[],
  torches: readonly Mark[],
  frame: number,
  lit: boolean,
) {
  for (const p of props) PROP_FRAME[p.id]?.(g, p, frame, lit);
  for (const t of torches) fire(g, t.x, t.y - 5, 4, 5, frame + t.x, 1);
}
/** Whether (x, y) is on a floor prop (seasons and events keep their scatter off them). */
export const onProp = (props: readonly Prop[], x: number, y: number) =>
  props.some((p) => x >= p.x - 1 && x <= p.x + p.w && y >= p.y - p.h - 1 && y <= p.y + 1);

export interface DwarfLook {
  readonly apprentice?: boolean | undefined;
  /** On the board, the project's look; the beard stays the thread's. */
  readonly tunic?: number | undefined;
  readonly look: number;
  readonly state: "work" | "ask" | "idle";
  readonly offset: number;
}
export interface Pose {
  readonly walking: boolean;
  readonly act?: string | null | undefined;
  readonly carry?: boolean | undefined;
  /** Pixels up. */
  readonly hop?: number | undefined;
  readonly icon?: Icon | null | undefined;
}

/**
 * A dwarf with its feet at (x, y), facing dir (1 = right, where its anvil is). Returns where its
 * hammer strikes this frame, if it does.
 */
export function drawDwarf(
  g: G,
  d: DwarfLook,
  x: number,
  y: number,
  frame: number,
  dir: number,
  pose: Pose,
): Point | null {
  const [tunic, shade] = d.apprentice ? [C.copperD, C.copperDD] : lookAt(d.tunic ?? d.look);
  const beard = lookAt(d.look)[2];
  const pal = { ...current.headPal, T: tunic, t: shade, B: beard };
  const { walking } = pose;
  const sit = pose.act === "sit" && !walking;
  const top = y - DWARF.length + (sit ? 1 : 0) - (pose.hop ?? 0);
  const bob = walking && frame % 2 ? -1 : 0;
  const rows = current.dwarfRows;
  const legs = walking ? (frame % 2 ? STEP : rows.slice(-3)) : sit ? SIT : rows.slice(-3);
  sprite(g, [...rows.slice(0, -3), ...legs], x - 5, top - current.lift + bob, pal, dir < 0);
  const hand = { x: x + (dir > 0 ? 5 : -6), y: top + 10 + bob };
  const icon = pose.icon ?? (d.state === "ask" && !walking ? "bang" : null);
  if (icon) bubble(g, x - 3, top - 12 - current.lift, icon);
  if (walking || pose.act || d.apprentice) {
    held(g, pose, hand, frame, dir, y);
    return null;
  }
  if (d.state === "ask") {
    rect(g, hand.x, hand.y + 1, 1, 4, C.wood);
    rect(g, hand.x - 1, hand.y + 5, 3, 2, C.iron);
    return null;
  }
  const beat = (frame + d.offset) % 6;
  const swing = beat < 3 ? 0 : beat < 4 ? 1 : 2;
  hammer(g, hand.x, hand.y, swing, dir);
  return swing === 2 && beat === 4 ? { x: hand.x + dir * 5, y: hand.y } : null;
}
/** What a dwarf away from its anvil has in hand: ore, a mug or a broom. */
function held(g: G, { act, carry }: Pose, hand: Point, frame: number, dir: number, y: number) {
  if (carry || act === "pick") {
    const ox = act === "pick" ? hand.x + dir * 2 : hand.x;
    const oy = act === "pick" ? y - 3 : hand.y - 3;
    rect(g, ox - 1, oy, 3, 3, C.stone2);
    rect(g, ox - 1, oy + 2, 3, 1, C.stone);
    rect(g, ox, oy, 1, 1, C.copperL);
  }
  if (act === "drink" || act === "cheer")
    mug(g, hand.x - 1, hand.y - (act === "cheer" ? 7 : frame % 10 < 4 ? 4 : 0));
  if (act === "sweep") {
    const sway = frame % 6 < 3 ? 1 : -1;
    for (let i = 0; i < 4; i++) rect(g, hand.x + dir * Math.floor(i / 2), hand.y + i, 1, 1, C.wood);
    rect(g, hand.x + dir * 2 + sway - 1, hand.y + 4, 3, 1, C.copperL);
    if (frame % 6 < 2) rect(g, hand.x + dir * 4 + sway, hand.y + 4, 1, 1, C.stone2);
  }
}

// The forge cat, facing right: curled up asleep, or walking (two leg frames).
const CAT_REST = ["......c.c", ".ccccccdc", "ccccccccc", "ddccccccd"];
const CAT_WALK = ["......c.c", "d.....cec", ".ccccccc.", ".ccccccc."];
const CAT_LEGS = [".c.c..c.c", "..c.c..c."];
const HEART = ["x.x", "xxx", ".x."];
const ZED = ["xxx", ".x.", "xxx"];
export const PARTY = ["#ff5fa2", "#ffd23f", "#4fc3f7", "#7ee081", "#b388ff"];
const PURR_MS = 1500;

/** The cat at (x, y): asleep with a drifting "z", or walking; hearts rise while it purrs. */
export function drawCat(
  g: G,
  x: number,
  y: number,
  walking: boolean,
  dir: number,
  frame: number,
  sincePurr: number,
) {
  const rows = walking ? [...CAT_WALK, CAT_LEGS[frame % 2] ?? ""] : CAT_REST;
  sprite(g, rows, x - 4, y - rows.length, { c: C.copper, d: C.copperD, e: C.eye }, dir < 0);
  if (sincePurr < PURR_MS)
    sprite(g, HEART, x + 1, y - 8 - Math.round((sincePurr / PURR_MS) * 6), { x: PARTY[0]! });
  else if (!walking && mod(frame, 30) < 20)
    sprite(
      g,
      ZED,
      x + 3 + Math.floor(mod(frame, 30) / 10),
      y - 7 - Math.floor(mod(frame, 30) / 5),
      { x: C.white },
    );
}
export function drawAnvil(g: G, x: number, y: number, hot: boolean, frame: number) {
  sprite(g, ANVIL, x - 6, y - ANVIL.length, PAL);
  if (hot) {
    rect(g, x - 2, y - 7, 4, 1, frame % 4 < 2 ? C.lavaL : C.flame);
    rect(g, x - 1, y - 7, 2, 1, C.white);
  }
}
