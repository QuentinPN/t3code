// Theme, season and event art: each a layer drawn over the classic forge. Positions come from
// scene.places (spots, sky, floor bands) and scene.marks (ledges, lamps, shields, valves noted
// while the background painted).
import type { EventId, Look, SeasonId, ThemeId } from "./look";
import {
  barrel,
  BEARD,
  bricks,
  C,
  compose,
  current,
  DWARF,
  ellipse,
  fire,
  hash,
  mod,
  panels,
  PARTY,
  planks,
  rect,
  sprite,
  STEAM,
  STEAM_D,
  type ArtScene,
  type G,
  type Head,
  type Layer,
  type Mark,
  type ThemeArt,
} from "./paint";

const SNOW = "#eef4ff";
const SNOW2 = "#b9c9e2";
const STRING = "#d8d0c0";
const TRICOLOUR = ["#2a4fd0", "#f4f4f4", "#e0232e"];
const LEAVES = ["#d9822b", "#b5401f", "#e3b23c", "#8a4a22"];
const BLOOMS = ["#ff9ac0", "#fff1a8", "#c9a0ff", "#ffffff"];
const LIGHTS = ["#ff3b3b", "#ffd23f", "#4fc3f7", "#7ee081"];
const pick = (colors: readonly string[], i: number) => colors[mod(i, colors.length)]!;

/**
 * Stateless particles: particle i's place is a function of t, so the count is fixed and a still
 * frame (t stays put) gets a still. The strip, much shorter than the room, gets half as many.
 */
function drift(
  scene: ArtScene,
  t: number,
  n: number,
  vy: number,
  sway: number,
  draw: (x: number, y: number, i: number) => void,
) {
  const { w, h } = scene;
  const count = scene.kind === "strip" ? Math.ceil(n / 2) : n;
  for (let i = 0; i < count; i++) {
    const y = mod(hash(i, 42) * h + t * vy * (0.6 + 0.8 * hash(i, 41)), h);
    const x = mod(hash(i, 43) * w + Math.sin(t / 7 + i * 1.7) * sway, w);
    draw(Math.round(x), Math.round(y), i);
  }
}
const confetti = (g: G, scene: ArtScene, t: number, colors: readonly string[]) =>
  drift(scene, t, 24, 0.5, 2, (x, y, i) =>
    rect(g, x, y, (t + i) % 4 < 2 ? 2 : 1, 1, pick(colors, i)),
  );
function fireworks(g: G, scene: ArtScene, t: number, colors: readonly string[]) {
  const { sky } = scene.places;
  const period = 28;
  for (let i = 0; i < (scene.kind === "strip" ? 2 : 3); i++) {
    const at = t + Math.floor(hash(i, 61) * period);
    const p = at % period;
    const cycle = Math.floor(at / period);
    if (p >= 14) continue;
    const cx = Math.round(scene.w * (0.12 + 0.76 * hash(i, cycle)));
    const cy = Math.round(sky.y0 + hash(cycle, i) * (sky.y1 - sky.y0));
    const r = Math.min(p, 6);
    const color = pick(colors, i + cycle);
    for (let k = 0; k < 8; k++) {
      if (p > 10 && k % 2) continue;
      const a = (k * Math.PI) / 4;
      rect(g, cx + Math.round(Math.cos(a) * r), cy + Math.round(Math.sin(a) * r), 1, 1, color);
      if (r > 3)
        rect(
          g,
          cx + Math.round(Math.cos(a) * (r - 2)),
          cy + Math.round(Math.sin(a) * (r - 2)),
          1,
          1,
          C.white,
        );
    }
  }
}
/** Flags on a sagging string. */
function bunting(g: G, w: number, y: number, colors: readonly string[]) {
  const sag = (x: number) => Math.round(2 * Math.sin((mod(x, 40) / 40) * Math.PI));
  for (let x = 0; x < w; x++) rect(g, x, y + sag(x), 1, 1, STRING);
  for (let x = 2, k = 0; x < w - 2; x += 5, k++) {
    const color = pick(colors, k);
    rect(g, x, y + sag(x + 1) + 1, 3, 1, color);
    rect(g, x, y + sag(x + 1) + 2, 3, 1, color);
    rect(g, x + 1, y + sag(x + 1) + 3, 1, 1, color);
  }
}
/** Scattered on the floor bands, clear of spots. */
function scatter(
  scene: ArtScene,
  n: number,
  seed: number,
  draw: (x: number, y: number, i: number) => void,
) {
  const { floor, spots } = scene.places;
  for (let i = 0; i < n; i++) {
    const band = floor[i % floor.length];
    if (!band || band.x1 <= band.x0) continue;
    const x = Math.round(band.x0 + hash(i, seed) * (band.x1 - band.x0));
    const y = Math.round(band.y0 + hash(seed, i) * (band.y1 - band.y0));
    if (
      Object.values(spots).every((s) => Math.abs(x - s.x) > 7 || Math.abs(y - s.y) > 10) &&
      scene.clearAt(x, y)
    )
      draw(x, y, i);
  }
}
const forLedges = (scene: ArtScene, fn: (l: Mark) => void) => scene.marks.ledge.forEach(fn);
function cap(g: G, l: Mark, color: string) {
  rect(g, l.x, l.y - 1, l.w, 1, color);
  for (let i = 0; i < l.w; i += 3)
    if (hash(l.x + i, l.y) > 0.55) rect(g, l.x + i, l.y - 2, Math.min(2, l.w - i), 1, color);
}
function balloons(g: G, x: number, y: number, k: number) {
  for (const [dx, dy, j] of [
    [-3, 1, 0],
    [0, -1, 1],
    [3, 1, 2],
  ] as const) {
    rect(g, x + dx, y + dy + 7, 1, 4 - dy, STRING);
    ellipse(g, x + dx, y + dy + 3, 2, 3, pick(PARTY, k + j));
    rect(g, x + dx - 1, y + dy + 1, 1, 1, "#ffffff");
  }
}
function gear(g: G, cx: number, cy: number, r: number, turn: number, color: string) {
  ellipse(g, cx, cy, r, r, color);
  for (let k = 0; k < 8; k++) {
    const a = turn + (k * Math.PI) / 4;
    rect(
      g,
      cx + Math.round(Math.cos(a) * (r + 1)),
      cy + Math.round(Math.sin(a) * (r + 1)),
      1,
      1,
      color,
    );
  }
  ellipse(g, cx, cy, Math.max(1, r - 2), Math.max(1, r - 2), C.copperD);
  rect(g, cx, cy, 1, 1, C.dark);
}
const brazierAt = (scene: ArtScene) => [scene.places.spots.c, scene.places.spots.d];

// Headgear rows (they replace the helmet rows 0-2; extra rows stack above). A tunic-coloured T
// takes each dwarf's own colour.
const topHat = (brim: string, below: readonly string[] = []) => [
  "..XXXXXX..",
  "..XXXXXX..",
  "..XqqqqX..",
  brim,
  ...below,
];

const THEMES: Record<ThemeId, ThemeArt> = {
  classic: {},
  futurist: {
    palette: {
      void: "#05070d",
      dark: "#0a0e17",
      brick: "#1b2230",
      brick2: "#232c3d",
      mortar: "#0a0e17",
      stone: "#2f3a4d",
      stone2: "#47556b",
      iron: "#5d6b80",
      steel: "#aebccc",
      white: "#e8f6ff",
      lava: "#2fc4ff",
      lavaL: "#9cecff",
      lavaD: "#7b3dff",
      yellow: "#ff4fd8",
      ember: "#b9f4ff",
      flame: "#ffffff",
      copper: "#5d6b80",
      copperL: "#93a6bf",
      copperD: "#3c495c",
      copperDD: "#283243",
      wood: "#2f3a4d",
      woodD: "#1b2230",
      soot: "#160b33",
      red: "#ff4fd8",
      blue: "#2fc4ff",
      blueD: "#155f8c",
      shieldD: "#7d1f6b",
      tile: "#141a25",
      grout: "#1c2433",
      neonA: "#2fc4ff",
      neonB: "#ff4fd8",
    },
    looks: [
      ["#d8e2ee", "#9aa8ba", BEARD.white],
      ["#2fc4ff", "#1a7fb0", BEARD.rust],
      ["#ff4fd8", "#a8288f", BEARD.tan],
      ["#3a4456", "#262e3c", BEARD.steel],
      ["#7b3dff", "#4f22b0", BEARD.amber],
      ["#c9d63a", "#8a9420", "#6f6d7f"],
    ],
    wall: panels,
    head: { rows: ["..hhhhhh..", ".hHHHHHHh.", ".HHHHHHHH."] },
    face: { 4: "..vvvvvv.." },
    pal: { v: "#2fc4ff" },
    lamp: (g, x, y) => {
      rect(g, x, y - 2, 2, 6, C.neonB);
      rect(g, x, y - 1, 1, 4, "#ffd0f4");
    },
    shield: (g, cx, cy) => {
      rect(g, cx - 4, cy - 3, 9, 7, C.neonA);
      rect(g, cx - 3, cy - 2, 7, 5, C.void);
      rect(g, cx - 2, cy - 1, 4, 1, C.neonA);
      rect(g, cx - 2, cy + 1, 5, 1, C.neonB);
    },
    bg(g, scene) {
      const { runs, rail, base } = scene.places;
      for (const [x0, x1] of runs) {
        rect(g, x0, rail, x1 - x0, 1, C.neonA);
        rect(g, x0, base, x1 - x0, 1, C.neonB);
      }
    },
    frame(g, scene, t) {
      const { runs, rail, base } = scene.places;
      for (const [x0, x1] of runs)
        if (x1 - x0 > 6)
          for (const y of [rail, base])
            rect(g, x0 + mod(t * 3 + y * 7, x1 - x0 - 3), y, 3, 1, C.white);
      for (const s of scene.marks.shield)
        rect(g, s.x - 3, s.y - 2 + mod(t + s.x, 5), 7, 1, "#123a4d");
    },
  },
  pirate: {
    palette: {
      void: "#0b0705",
      dark: "#160e09",
      brick: "#4b2f1f",
      brick2: "#5b3a27",
      mortar: "#22150d",
      stone: "#6c4a31",
      stone2: "#86603f",
      tile: "#4b2f1f",
      grout: "#2c1b11",
      red: "#a31d1d",
      blue: "#1d6aa3",
      blueD: "#11466f",
      liq: "#1d6aa3",
      liqL: "#4ea2d8",
      liqD: "#e6f6ff",
      liqHot: "#bfe6ff",
      liqLine: "#11466f",
    },
    looks: [
      ["#e6e2d8", "#a8a090", "#2a1d14"],
      ["#a31d1d", "#6e1212", BEARD.rust],
      ["#1d3a6e", "#122548", BEARD.tan],
      ["#3a2a1c", "#24190f", BEARD.steel],
      ["#d9a23a", "#a0731e", BEARD.brown],
      ["#2e5a3a", "#1d3d26", BEARD.white],
    ],
    wall: planks,
    floor: (g, y0, w, h) => planks(g, 0, y0, w, h - y0),
    head: { rows: ["..XXXXXX..", ".XXXqXXXX.", "XXXXXXXXXX"] },
    face: { 3: "..sssszs..", 4: "..seszzs.." },
    pal: { X: "#2a2030", q: BEARD.white, z: "#120e17" },
    lamp: (g, x, y) => {
      rect(g, x, y - 2, 2, 1, C.dark);
      rect(g, x - 1, y - 1, 4, 5, C.copperD);
      rect(g, x, y, 2, 3, C.yellow);
    },
    shield: (g, cx, cy) => {
      ellipse(g, cx, cy, 4, 4, C.copper);
      ellipse(g, cx, cy, 3, 3, C.liq);
      rect(g, cx - 1, cy - 2, 2, 1, C.liqL);
    },
    bg(g, scene) {
      for (const { x, y } of brazierAt(scene)) {
        barrel(g, x, y);
        ellipse(g, x + 6, y - 2, 2, 1, "#b89a62");
        rect(g, x + 6, y - 2, 1, 1, "#7a6238");
      }
    },
    frame(g, scene, t) {
      for (const l of scene.marks.lamp)
        rect(g, l.x, l.y + 1, 2, 1, hash(l.x, t) > 0.5 ? C.lavaL : C.yellow);
      for (const s of scene.marks.shield)
        rect(g, s.x - 2 + mod(t + s.x, 5), s.y + 1, 1, 1, C.liqHot);
    },
  },
  viking: {
    palette: {
      void: "#0b0c0f",
      dark: "#15171b",
      brick: "#3a3f47",
      brick2: "#464c55",
      mortar: "#1b1e23",
      stone: "#5b626c",
      stone2: "#757d88",
      tile: "#363b43",
      grout: "#2a2e35",
      wood: "#6e4b2b",
      woodD: "#4b3220",
      soot: "#22262c",
      copper: "#9c7a4a",
      copperL: "#c9a467",
      copperD: "#6e5532",
      copperDD: "#4b3a22",
      red: "#a8322a",
      blue: "#2f5f9c",
      blueD: "#1f3f6a",
    },
    looks: [
      ["#6e4b2b", "#4b3220", "#e3c27a"],
      ["#7a7f86", "#55595f", "#b5401f"],
      ["#8a2a2a", "#5e1a1a", "#d9a23a"],
      ["#3e6a4a", "#2a4a33", BEARD.tan],
      ["#2f5f9c", "#1f3f6a", BEARD.white],
      ["#a08a6a", "#74624a", BEARD.rust],
    ],
    wall: (g, x0, y0, w, h, seed) => bricks(g, x0, y0, w, h, seed, 20, 8),
    head: { rows: ["u........u", "u..hhhh..u", ".uhHHHHHu.", ".HHHHHHHH."] },
    face: { 10: "sTTTBBTTts", 11: "sTLLrrLLts" },
    pal: { u: "#e8dcc0", r: "#c9a467" },
    lamp: (g, x, y) => {
      rect(g, x, y + 1, 2, 3, C.wood);
      rect(g, x - 1, y + 3, 4, 1, C.iron);
    },
    shield: (g, cx, cy, color, _dark, sign) => {
      ellipse(g, cx, cy, 4, 4, C.copperD);
      ellipse(g, cx, cy, 3, 3, (x, y) => ((x - cx) * (y - cy) >= 0 ? color : sign));
      rect(g, cx, cy, 1, 1, C.steel);
    },
    bg(g, scene) {
      // Carved runes beside each shield.
      const RUNES = [
        ["x..", "xx.", "x.x", "x..", "x.."],
        [".x.", "xxx", ".x.", ".x.", ".x."],
        ["x.x", ".x.", "x.x", "x.x", "x.x"],
      ];
      for (const s of scene.marks.shield)
        for (const [dx, k] of [
          [-9, 0],
          [7, 1],
        ] as const)
          sprite(g, RUNES[(k + Math.floor(hash(s.x) * 3)) % 3]!, s.x + dx, s.y - 2, {
            x: C.mortar,
          });
      for (const { x, y } of brazierAt(scene)) {
        rect(g, x - 4, y - 7, 9, 2, C.iron);
        rect(g, x - 3, y - 5, 7, 1, C.iron);
        rect(g, x - 3, y - 4, 1, 4, C.iron);
        rect(g, x + 3, y - 4, 1, 4, C.iron);
        rect(g, x - 3, y - 8, 7, 1, C.lavaD);
      }
    },
    frame(g, scene, t) {
      for (const l of scene.marks.lamp) fire(g, l.x - 1, l.y - 4, 4, 5, t + l.x, 1);
      for (const { x, y } of brazierAt(scene)) fire(g, x - 3, y - 14, 7, 6, t, 1);
    },
  },
  steampunk: {
    palette: {
      brick: "#3d2b22",
      brick2: "#4b3529",
      mortar: "#1d130e",
      stone: "#5f4636",
      stone2: "#7b5c45",
      tile: "#3a2a21",
      grout: "#2a1d15",
      copper: "#d39b45",
      copperL: "#f2cc72",
      copperD: "#9b6a28",
      copperDD: "#6b4518",
      iron: "#6f5f4f",
      steel: "#cbb68c",
      wood: "#5a3a22",
      woodD: "#3a2414",
      red: "#8a2a1a",
      blue: "#3a6a6a",
      blueD: "#244848",
      shieldD: "#4a160d",
    },
    looks: [
      ["#6b3a22", "#4a2616", BEARD.white],
      ["#7a1f2a", "#52141c", BEARD.rust],
      ["#4a5a2a", "#323d1c", BEARD.tan],
      ["#2a3a5a", "#1c273d", BEARD.steel],
      ["#8a6a3a", "#5e4826", BEARD.brown],
      ["#3a3a3a", "#262626", BEARD.amber],
    ],
    wall: panels,
    head: { rows: topHat(".XXXXXXXX.", [".QgQssQgQ."]) },
    pal: { X: "#2a1d1a", q: "#9b6a28", Q: "#d39b45", g: "#7fd0c8" },
    lamp: (g, x, y) => {
      rect(g, x, y - 2, 2, 1, C.copper);
      rect(g, x - 1, y - 1, 4, 3, "#f2e6b0");
      rect(g, x, y, 2, 1, C.yellow);
      rect(g, x - 1, y + 2, 4, 1, C.copperD);
    },
    shield: () => {}, // a gear turns there, drawn per frame
    frame(g, scene, t) {
      for (const s of scene.marks.shield) {
        gear(g, s.x, s.y, 3, t * 0.15, C.copper);
        gear(g, s.x + 5, s.y - 4, 1, -t * 0.3, C.copperL);
      }
      // Steam puffs from the valves.
      for (const v of scene.marks.valve) {
        const p = mod(t + Math.floor(hash(v.x) * 20), 20);
        if (p < 14)
          rect(
            g,
            v.x - 1 + Math.round(Math.sin(p / 3)),
            v.y - 4 - Math.floor(p / 2),
            p > 8 ? 3 : 2,
            2,
            p > 9 ? STEAM_D : STEAM,
          );
      }
    },
  },
};

const SEASONS: Record<SeasonId, Layer> = {
  winter: {
    bg(g, scene) {
      forLedges(scene, (l) => cap(g, l, SNOW));
      scene.marks.ground.forEach((l) => cap(g, l, SNOW2));
      scatter(scene, 12, 71, (x, y) => rect(g, x - 1, y, 3, 1, SNOW));
    },
    fx: (g, scene, t) =>
      drift(scene, t, 24, 0.35, 2, (x, y, i) => rect(g, x, y, 1, 1, i % 3 ? SNOW : SNOW2)),
  },
  spring: {
    bg(g, scene) {
      forLedges(scene, (l) => {
        if (hash(l.x, l.y) < 0.4) return;
        for (let i = 0; i < l.w; i += 2) {
          const len = Math.floor(hash(i, l.x) * 4);
          if (!len) continue;
          rect(g, l.x + i, l.y, 1, len, "#4f9a3a");
          if (hash(l.x + i, 3) > 0.7) rect(g, l.x + i, l.y + len, 1, 1, pick(BLOOMS, i));
        }
      });
      scatter(scene, 12, 73, (x, y, i) => {
        rect(g, x, y, 1, 1, "#4f9a3a");
        rect(g, x, y - 1, 1, 1, pick(BLOOMS, i));
      });
    },
    fx: (g, scene, t) =>
      drift(scene, t, 16, 0.25, 4, (x, y, i) => rect(g, x, y, 1, 1, pick(BLOOMS, i % 2))),
  },
  summer: {
    fx: (g, scene, t) =>
      drift(scene, t, 12, -0.08, 6, (x, y, i) => {
        if (hash(i, Math.floor((t + i * 3) / 5)) > 0.35)
          rect(g, x, y, 1, 1, i % 3 ? "#e8f070" : "#ffd27a");
      }),
  },
  autumn: {
    bg: (g, scene) => scatter(scene, 16, 79, (x, y, i) => rect(g, x, y, 2, 1, pick(LEAVES, i))),
    fx: (g, scene, t) =>
      drift(scene, t, 14, 0.3, 5, (x, y, i) =>
        rect(g, x, y, (t + i) % 8 < 4 ? 2 : 1, (t + i) % 8 < 4 ? 1 : 2, pick(LEAVES, i)),
      ),
  },
};

interface EventArt extends Layer {
  readonly hat?: Head;
}
const EVENTS: Record<EventId, EventArt> = {
  birthday: {
    hat: {
      rows: ["....qq....", "....TT....", "...TwwT...", "...wTTw...", "..TwwTTw..", ".TTwwTTww."],
      pal: { q: "#ffd23f", w: "#f4f4f4" },
    },
    bg(g, scene) {
      const {
        top,
        balloons: spots,
        spots: { a },
      } = scene.places;
      bunting(g, scene.w, top, PARTY);
      spots.forEach((s, k) => balloons(g, s.x, s.y, k * 2));
      rect(g, a.x - 5, a.y - 1, 11, 1, C.steel);
      rect(g, a.x - 4, a.y - 6, 9, 5, "#f3e3c8");
      rect(g, a.x - 4, a.y - 6, 9, 1, "#ff7aa8");
      rect(g, a.x - 4, a.y - 4, 9, 1, "#ff7aa8");
      for (const dx of [-2, 0, 2]) rect(g, a.x + dx, a.y - 9, 1, 3, dx ? "#7ac8ff" : "#ffd23f");
    },
    frame(g, scene, t) {
      const { a } = scene.places.spots;
      for (const dx of [-2, 0, 2])
        rect(
          g,
          a.x + dx,
          a.y - 10 - (hash(dx + 3, t) > 0.6 ? 1 : 0),
          1,
          1,
          hash(t, dx + 3) > 0.4 ? "#ffd27a" : "#f5a020",
        );
    },
    fx: (g, scene, t) => confetti(g, scene, t, PARTY),
  },
  christmas: {
    hat: {
      rows: [".......q..", "....XXX...", "...XXXX...", "..XXXXXX..", ".qqqqqqqq."],
      pal: { X: "#c8202a", q: "#f4f4f4" },
    },
    bg(g, scene) {
      const {
        garland: y,
        spots: { b },
      } = scene.places;
      for (let x = 0; x < scene.w; x++) {
        const s = Math.round(3 * Math.sin((mod(x, 16) / 16) * Math.PI));
        rect(g, x, y + s, 1, 2, x % 2 ? "#2e6b34" : "#1f4d25");
        if (mod(x, 16) === 8) rect(g, x, y + s + 2, 1, 1, x % 32 ? "#ffd23f" : "#ff3b3b");
      }
      rect(g, b.x - 1, b.y - 2, 2, 2, C.wood);
      for (let tier = 0; tier < 3; tier++)
        for (let row = 0; row < 4; row++)
          rect(
            g,
            b.x - row - tier,
            b.y - 14 + tier * 4 + row,
            (row + tier) * 2 + 1,
            1,
            row % 2 ? "#1f6b2c" : "#2e8b3e",
          );
      rect(g, b.x, b.y - 15, 1, 1, "#ffd23f");
    },
    frame(g, scene, t) {
      const {
        garland: y,
        spots: { b },
      } = scene.places;
      const beat = Math.floor(t / 4);
      for (let x = 4, k = 0; x < scene.w; x += 8, k++)
        if ((k + beat) % 3)
          rect(
            g,
            x,
            y + Math.round(3 * Math.sin((mod(x, 16) / 16) * Math.PI)) + 2,
            1,
            1,
            pick(LIGHTS, k + beat),
          );
      const bulbs = [
        [-3, -4],
        [2, -6],
        [-1, -9],
        [3, -3],
        [0, -12],
        [-4, -2],
      ] as const;
      bulbs.forEach(([dx, dy], k) => {
        if ((k + beat) % 2) rect(g, b.x + dx, b.y + dy, 1, 1, pick(LIGHTS, k + beat));
      });
    },
  },
  halloween: {
    hat: {
      rows: ["....X.....", "....XX....", "...XXX....", "...XXXX...", "..XqqqqX..", "XXXXXXXXXX"],
      pal: { X: "#3a2450", q: "#e8771e" },
    },
    bg(g, scene) {
      for (const { x, y } of [scene.places.spots.a, scene.places.spots.b]) {
        rect(g, x - 3, y - 4, 7, 4, "#e8771e");
        rect(g, x - 2, y - 5, 5, 1, "#e8771e");
        rect(g, x - 1, y - 5, 1, 5, "#b8520e");
        rect(g, x + 1, y - 5, 1, 5, "#b8520e");
        rect(g, x, y - 6, 1, 1, "#3e8a4a");
      }
    },
    frame(g, scene, t) {
      const glow = hash(t, 9) > 0.3 ? "#ffd27a" : "#f5a020";
      for (const { x, y } of [scene.places.spots.a, scene.places.spots.b]) {
        rect(g, x - 2, y - 4, 1, 1, glow);
        rect(g, x + 2, y - 4, 1, 1, glow);
        rect(g, x - 1, y - 2, 3, 1, glow);
      }
    },
    // Bats flap across the sky band, both ways.
    fx(g, scene, t) {
      const { sky } = scene.places;
      for (let i = 0; i < (scene.kind === "strip" ? 3 : 6); i++) {
        const x = mod(
          hash(i, 51) * scene.w + (i % 2 ? 1 : -1) * t * (0.6 + 0.6 * hash(i, 52)),
          scene.w,
        );
        const y = sky.y0 + hash(i, 53) * (sky.y1 - sky.y0) + Math.sin(t / 3 + i) * 2;
        const rows =
          (t + i) % 4 < 2 ? ["x.....x", ".xxrxx.", "...x..."] : ["...x...", ".xxrxx.", "x.....x"];
        sprite(g, rows, Math.round(x) - 3, Math.round(y), { x: "#7a52a0", r: "#ff5050" });
      }
    },
  },
  easter: {
    hat: {
      rows: ["..q....q..", ".qXq..qXq.", ".qXq..qXq.", "..qqqqqq..", ".qqqqqqqq."],
      pal: { q: "#f4f4f4", X: "#ff9ac0" },
    },
    bg: (g, scene) =>
      scatter(scene, 10, 83, (x, y, i) => {
        rect(g, x, y - 2, 2, 3, pick(PARTY, i));
        rect(g, x, y - 1, 2, 1, "#ffffff");
      }),
  },
  stpatrick: {
    hat: { rows: topHat("XXXXXXXXXX"), pal: { X: "#2e8b3e", q: "#ffd23f" } },
    bg(g, scene) {
      scatter(scene, 10, 89, (x, y) => {
        for (const [dx, dy] of [
          [0, 0],
          [-1, -1],
          [1, -1],
          [0, -2],
        ] as const)
          rect(g, x + dx, y + dy, 1, 1, "#3fae4a");
        rect(g, x, y + 1, 1, 1, "#1f6b2c");
      });
      const { x, y } = scene.places.spots.b;
      rect(g, x - 3, y - 5, 7, 5, "#1a1a1a");
      rect(g, x - 4, y - 6, 9, 1, "#2e2e2e");
      rect(g, x - 3, y - 7, 7, 1, "#f5d020");
      rect(g, x - 2, y - 8, 5, 1, "#ffe680");
    },
  },
  newyear: {
    fx(g, scene, t) {
      fireworks(g, scene, t, ["#ffd23f", "#ff5fa2", "#4fc3f7", "#f4f4f4"]);
      confetti(g, scene, t, PARTY);
    },
  },
  valentine: {
    fx: (g, scene, t) =>
      drift(scene, t, 10, -0.3, 3, (x, y, i) =>
        sprite(g, [".x.x.", "xxxxx", ".xxx.", "..x.."], x - 2, y, {
          x: i % 2 ? "#ff4f7a" : "#ff9ac0",
        }),
      ),
  },
  bastille: {
    bg: (g, scene) => bunting(g, scene.w, scene.places.top, TRICOLOUR),
    fx: (g, scene, t) => fireworks(g, scene, t, TRICOLOUR),
  },
};

let lookKey = "";

/** Switches to a look; returns whether the theme changed, as opposed to its season or events only. */
export function applyLook(next: Look): { changed: boolean; themeChanged: boolean } {
  const key = JSON.stringify(next);
  if (key === lookKey) return { changed: false, themeChanged: false };
  const theme = THEMES[next.theme];
  const themeChanged = theme !== current.theme;
  lookKey = key;
  current.theme = theme;
  compose(theme);
  current.layers = [
    theme,
    ...(next.season ? [SEASONS[next.season]] : []),
    ...next.events.toReversed().map((id) => EVENTS[id]),
  ];
  const hat = next.events.map((id) => EVENTS[id].hat).find(Boolean);
  const head = hat ?? theme.head;
  const body = DWARF.map((row, i) => theme.face?.[i] ?? row);
  current.dwarfRows = head ? [...head.rows, ...body.slice(3)] : body;
  current.lift = current.dwarfRows.length - DWARF.length;
  current.headPal = { ...theme.pal, ...hat?.pal };
  return { changed: true, themeChanged };
}
