// The forge's runtime: one set of dwarves shared by the strip and the room, painted on canvases
// that React mounts. Nothing here re-renders React; the paint loop draws imperatively.
import { msg } from "gt-react";

import { m } from "~/i18n/messages";
import { assignSlots, MAX_DWARVES, type DwarfState, type ForgeAgent } from "./agents";
import { hashString, type Look } from "./look";
import { applyLook } from "./looks";
import {
  BASE_LOOKS,
  C,
  CHAT_ICONS,
  current,
  drawAnvil,
  drawCat,
  drawDwarf,
  DWARF,
  emptyMarks,
  hash,
  lookAt,
  markInto,
  propFrames,
  rect,
  type Icon,
  type Marks,
  type Places,
  type Pose,
} from "./paint";
import {
  apprenticeCount,
  meetUp,
  nextBreakAt,
  pickErrand,
  pickWander,
  planRoom,
  pointAlong,
  routeAt,
  slotPlace,
  standAt,
  STRIP_H,
  walkVia,
  type Box,
  type Point,
  type RoomPlan,
  type Route,
  type RoutePlace,
  type SceneLayout,
  type Step,
} from "./plan";
import {
  paintRoomBackground,
  paintRoomFrame,
  paintStripBackground,
  paintStripFrame,
  roomClear,
  roomPlaces,
  stripClear,
  stripLayout,
  stripPlaces,
} from "./scenes";

// About 11 frames a second, as the injected forge drew.
const FRAME_MS = 90;
const WALK_MS = 2200;
const FADE_MS = 250;
const CAT_SPEED = 0.012;
const REACT_MS = 900;
const CHAT_BEAT_MS = 1400;
// How long a click keeps a quiet forge moving, for its sparks and reactions to play out.
const WAKE_MS = 3000;

const LABELS = {
  cat: msg("The forge cat"),
  ale: msg("Ale barrel"),
  apprentice: msg("Apprentice"),
  agent: msg("Agent"),
};

export type SceneKind = "strip" | "room";
const KINDS: readonly SceneKind[] = ["strip", "room"];
/** CSS px per art pixel, before the device pixel ratio. */
const ART_PX: Record<SceneKind, number> = { strip: 2, room: 4 };
export const STRIP_CSS_HEIGHT = STRIP_H * ART_PX.strip;

interface Walker {
  readonly id: number;
  readonly apprentice: boolean;
  slot: number;
  phase: "in" | "at" | "out";
  t0: number;
  offset: number;
  nextBreak: number;
  title: string;
  state: DwarfState | "idle";
  look: number;
  tunic: number | undefined;
  route: Route | null;
  at: Point;
  from: Point | null;
  out: { readonly gen: number; readonly line: readonly Point[] } | null;
  gone: boolean;
  leaving: boolean;
  react: { readonly t0: number; readonly kind: "jump" | "cheer" } | null;
}
interface Cat {
  purr: number;
  rest: number;
  home: boolean;
  route: Route;
  at: Point;
}
type Hit = Box & { readonly kind: "anvil" | "forge" | "ale" };
type Actor = Box &
  ({ readonly kind: "dwarf"; readonly ref: Walker } | { readonly kind: "cat"; readonly ref: Cat });

interface Scene {
  readonly kind: SceneKind;
  readonly artPx: number;
  canvas: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
  readonly art: HTMLCanvasElement;
  readonly bg: HTMLCanvasElement;
  w: number;
  h: number;
  scale: number;
  cssW: number;
  cssH: number;
  lay: SceneLayout | null;
  plan: RoomPlan | null;
  marks: Marks;
  places: Places;
  clearAt: (x: number, y: number) => boolean;
  gen: number;
  planKey: string;
  dirty: boolean;
  painted: boolean;
  actors: Actor[];
  hits: Hit[];
  fade: { readonly image: HTMLCanvasElement; readonly t0: number } | null;
  // The room only: where its wall starts (art px), the chat column it keeps clear (CSS px from
  // its left), and whether it is the board's.
  top: number;
  column: readonly [number, number] | null;
  board: boolean;
}

const scenes: Partial<Record<SceneKind, Scene>> = {};
function sceneOf(kind: SceneKind): Scene {
  const existing = scenes[kind];
  if (existing) return existing;
  const scene: Scene = {
    kind,
    artPx: ART_PX[kind],
    canvas: null,
    ctx: null,
    art: document.createElement("canvas"),
    bg: document.createElement("canvas"),
    w: 0,
    h: 0,
    scale: 1,
    cssW: 0,
    cssH: 0,
    lay: null,
    plan: null,
    marks: emptyMarks(),
    places: {
      top: 0,
      rail: 0,
      garland: 0,
      base: 0,
      runs: [],
      sky: { y0: 0, y1: 0 },
      balloons: [],
      floor: [],
      spots: { a: { x: 0, y: 0 }, b: { x: 0, y: 0 }, c: { x: 0, y: 0 }, d: { x: 0, y: 0 } },
    },
    clearAt: () => false,
    gen: 0,
    planKey: "",
    dirty: true,
    painted: false,
    actors: [],
    hits: [],
    fade: null,
    top: 12,
    column: null,
    board: false,
  };
  scenes[kind] = scene;
  return scene;
}
const shownScenes = () => KINDS.flatMap((kind) => (scenes[kind]?.canvas ? [scenes[kind]] : []));

const dwarves = new Map<string, Walker>(); // agent key -> dwarf
let leaving: Walker[] = [];
const crew = new Map<number, Walker>(); // apprentice index -> apprentice
let cat: Cat | null = null;
let sparks: Array<{
  scene: SceneKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}> = [];
let embers: Array<{ scene: SceneKind; x: number; y: number; vx: number; life: number }> = [];
let slots = new Map<string, number>();
let projectLooks = new Map<string, number>(); // project key -> look index, on the board
let lit = false;
let extra = 0;
let onBoard = false;
let agentsKey = "";
// Floor plans, counted across both scenes, so a route made in one is never fresh in the other.
let plans = 0;
let wakeUntil = 0;

/** An index into the theme's looks, so a theme change recolours dwarves already on screen. */
const lookOf = (key: string) => hashString(key) % BASE_LOOKS.length;

function newWalker(id: number, apprentice: boolean, now: number, at: Point): Walker {
  return {
    id,
    apprentice,
    slot: id,
    phase: apprentice ? "at" : "in",
    t0: now,
    offset: id * 2,
    nextBreak: nextBreakAt(Math.random, now),
    title: "",
    state: "idle",
    look: apprentice ? 2 + id * 3 : 0,
    tunic: undefined,
    route: null,
    at,
    from: null,
    out: null,
    gone: false,
    leaving: false,
    react: null,
  };
}

export interface ForgeLegend {
  readonly chips: ReadonlyArray<{ readonly key: string; readonly color: string }>;
  readonly extra: number;
}
let legend: ForgeLegend | null = null;
let legendKey = "null";
let legendSlots: ReadonlyArray<{ readonly key: string; readonly slot: number }> = [];
const legendListeners = new Set<() => void>();
export function subscribeLegend(listener: () => void) {
  legendListeners.add(listener);
  return () => {
    legendListeners.delete(listener);
  };
}
export const getLegend = () => legend;
function refreshLegend() {
  const next: ForgeLegend | null = onBoard
    ? { chips: legendSlots.map(({ key, slot }) => ({ key, color: lookAt(slot)[0] })), extra }
    : null;
  const key = JSON.stringify(next);
  if (key === legendKey) return;
  legendKey = key;
  legend = next;
  for (const listener of legendListeners) listener();
}

function setAgents(agents: readonly ForgeAgent[], board: boolean, now: number) {
  const result = assignSlots(slots, agents, MAX_DWARVES, (agent) => agent.key);
  slots = result.slots;
  // On the board each project on screen keeps a tunic while it has a dwarf (6 dwarves, 6 looks).
  const projects = board ? [...new Set(result.shown.map(({ item }) => item.projectKey))] : [];
  const looks = assignSlots(projectLooks, projects, BASE_LOOKS.length, (key) => key);
  projectLooks = looks.slots;
  legendSlots = looks.shown.map(({ item, slot }) => ({ key: item, slot }));
  for (const [key, d] of dwarves) {
    if (slots.has(key)) continue;
    dwarves.delete(key);
    const walked = d.phase === "at" ? 1 : Math.min(1, (now - d.t0) / WALK_MS);
    // One away from its anvil (on a break) walks out from where it is.
    leaving.push({
      ...d,
      route: null,
      from: d.route ? d.at : null,
      out: null,
      phase: "out",
      t0: now - (1 - walked) * WALK_MS,
    });
  }
  for (const { item: agent, slot } of result.shown) {
    const d = dwarves.get(agent.key) ?? newWalker(slot, false, now, { x: 0, y: 0 });
    d.title = agent.title || m(LABELS.agent);
    d.state = agent.state;
    d.look = lookOf(agent.key);
    d.tunic = board ? projectLooks.get(agent.projectKey) : undefined;
    dwarves.set(agent.key, d);
  }
  extra = result.extra;
  lit = agents.length > 0;
}

/** The agents to show and the look to draw; cheap to call on every render. */
export function updateForge(agents: readonly ForgeAgent[], board: boolean, look: Look) {
  const now = performance.now();
  const { changed, themeChanged } = applyLook(look);
  if (changed) {
    if (themeChanged) fadeOut(now);
    for (const scene of KINDS) if (scenes[scene]) scenes[scene].dirty = true;
  }
  const key = JSON.stringify([agents, board]);
  if (key !== agentsKey || changed) {
    agentsKey = key;
    onBoard = board;
    setAgents(agents, board, now);
    refreshLegend();
    kick();
  }
}

export function attachCanvas(kind: SceneKind, canvas: HTMLCanvasElement) {
  const scene = sceneOf(kind);
  scene.canvas = canvas;
  scene.ctx = canvas.getContext("2d");
  scene.w = scene.h = 0;
  scene.painted = false;
  scene.fade = null;
  listen();
  if (scene.cssW > 0) resizeScene(kind, scene.cssW, scene.cssH);
}
export function detachCanvas(kind: SceneKind, canvas: HTMLCanvasElement) {
  const scene = scenes[kind];
  if (scene?.canvas !== canvas) return;
  scene.canvas = null;
  scene.ctx = null;
  scene.fade = null;
  sparks = sparks.filter((s) => s.scene !== kind);
  embers = embers.filter((e) => e.scene !== kind);
  listen();
}

/** The canvas's CSS box; art pixels of artPx CSS px, scaled by an integer on screen. */
export function resizeScene(kind: SceneKind, cssW: number, cssH: number) {
  const scene = sceneOf(kind);
  scene.cssW = cssW;
  scene.cssH = cssH;
  const canvas = scene.canvas;
  if (!canvas || cssW <= 0 || cssH <= 0) return;
  const dpr = window.devicePixelRatio || 1;
  const scale = Math.max(1, Math.round(scene.artPx * dpr));
  const w = Math.max(1, Math.ceil((cssW * dpr) / scale));
  const h = Math.max(1, Math.ceil((cssH * dpr) / scale));
  if (w === scene.w && h === scene.h && scale === scene.scale) return;
  Object.assign(scene, { w, h, scale, dirty: true, fade: null });
  canvas.width = w * scale;
  canvas.height = h * scale;
  canvas.style.width = `${(w * scale) / dpr}px`;
  canvas.style.height = `${(h * scale) / dpr}px`;
  scene.art.width = scene.bg.width = w;
  scene.art.height = scene.bg.height = h;
  kick();
}

/**
 * The room's frame: whether it is the board's, where its wall starts (CSS px from its top) and
 * the chat column to keep the anvils out of (CSS px from its left; none on the board).
 */
export function frameRoom(
  board: boolean,
  topCss: number,
  column: readonly [number, number] | null,
) {
  const scene = sceneOf("room");
  const top = Math.max(0, Math.min(Math.ceil(topCss / scene.artPx), 30));
  const span = board ? null : column;
  const moved =
    span === null
      ? scene.column !== null
      : scene.column === null || span.some((x, i) => Math.abs(x - (scene.column?.[i] ?? 0)) > 1);
  if (top === scene.top && board === scene.board && !moved) return;
  Object.assign(scene, { top, board, column: span, dirty: true });
  kick();
}

function hitsOf(lay: SceneLayout): Hit[] {
  return [
    ...lay.anvils.map((a) => ({
      kind: "anvil" as const,
      x0: a.x - 6,
      y0: a.y - 6,
      x1: a.x + 6,
      y1: a.y,
    })),
    { kind: "forge", ...lay.forge },
    ...lay.props
      .filter((p) => p.id === "ale")
      .map((p) => ({ kind: "ale" as const, x0: p.x, y0: p.y - p.h, x1: p.x + p.w, y1: p.y })),
  ];
}

function rebuild(scene: Scene) {
  scene.dirty = false;
  const g = scene.bg.getContext("2d");
  if (!g) return;
  const { w, h } = scene;
  let lay: SceneLayout;
  if (scene.kind === "strip") {
    lay = stripLayout(w);
    scene.plan = null;
    scene.clearAt = (x, y) => stripClear(lay, x, y);
  } else {
    const column =
      scene.board || !scene.column
        ? null
        : ([0, 1].map((i) => Math.round((scene.column?.[i] ?? 0) / scene.artPx)) as [
            number,
            number,
          ]);
    const plan = planRoom(w, h, { top: scene.top, column });
    lay = plan;
    scene.plan = plan;
    scene.clearAt = (x, y) => roomClear(plan, x, y);
  }
  scene.lay = lay;
  scene.hits = hitsOf(lay);
  // A new floor plan sends everyone back to where they belong.
  const planKey = JSON.stringify([
    lay.anvils,
    lay.doors,
    lay.props,
    lay.world.lane,
    lay.world.open,
  ]);
  if (planKey !== scene.planKey) {
    scene.planKey = planKey;
    scene.gen = ++plans;
  }
  const marks = emptyMarks();
  const plan = scene.plan;
  markInto(marks, () => {
    if (plan) paintRoomBackground(g, w, h, scene.top, plan);
    else paintStripBackground(g, w, lay);
  });
  scene.marks = marks;
  scene.places = plan ? roomPlaces(w, h, scene.top, plan) : stripPlaces(w, lay);
  for (const layer of current.layers) layer.bg?.(g, scene);
}

// Breaks, apprentices and the cat, stepped from the paint loop. Routes are in the scene's art
// pixels and carry its layout generation: a new layout drops them and everyone starts over from
// where they belong. Standing still (reduced motion, or a quiet forge between paints) nobody
// takes a break or runs an errand.

const fresh = (walker: { route: Route | null }, scene: Scene) => walker.route?.gen === scene.gen;
const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const nearest = <T extends Point>(spots: readonly T[], at: Point) =>
  spots.reduce<T | null>(
    (best, s) => (!best || distance(s, at) < distance(best, at) ? s : best),
    null,
  );

function sendOff(
  walker: { route: Route | null; at: Point },
  scene: Scene,
  lay: SceneLayout,
  now: number,
  steps: readonly Step[],
  from: Point = walker.at,
  speed?: number,
): Route {
  const route: Route = {
    t0: now,
    from,
    steps: walkVia(lay.world, from, steps),
    gen: scene.gen,
    speed,
  };
  walker.route = route;
  return route;
}
function standStill(
  walker: { route: Route | null; at: Point },
  scene: Scene,
  now: number,
  at: Point,
) {
  walker.at = at;
  walker.route = { t0: now, from: at, steps: [], gen: scene.gen };
}
/** A working dwarf goes for a drink at the nearest barrel, then back to its anvil. */
function startBreak(d: Walker, scene: Scene, lay: SceneLayout, now: number) {
  const anvil = lay.anvils[d.slot];
  if (!anvil) return false;
  const stand = standAt(anvil);
  const ale = nearest(lay.world.spots.ale, stand);
  if (!ale) return false;
  sendOff(
    d,
    scene,
    lay,
    now,
    [
      { ...ale, stay: 3000 + Math.random() * 2500, act: "drink" },
      { ...stand, face: anvil.dir },
    ],
    stand,
  );
  return true;
}

function life(scene: Scene, lay: SceneLayout, now: number, still: boolean) {
  const { world, doors, anvils } = lay;
  // Working dwarves: one at a time takes a break, and hurries back when its agent needs you.
  let away = [...dwarves.values()].some((d) => d.route && fresh(d, scene));
  for (const d of dwarves.values()) {
    if (d.route && (still || !fresh(d, scene))) d.route = null;
    const anvil = anvils[d.slot];
    if (d.route && d.state !== "work" && !d.route.back && anvil) {
      sendOff(d, scene, lay, now, [{ ...standAt(anvil), face: anvil.dir }]).back = true;
    }
    if (still || d.route || d.phase !== "at" || d.state !== "work" || now < d.nextBreak) continue;
    d.nextBreak = nextBreakAt(Math.random, now);
    if (!away) away = startBreak(d, scene, lay, now);
  }

  // Apprentices from another floor plan start over somewhere on this one (or go, when leaving).
  for (const n of crew.values()) {
    if (fresh(n, scene)) continue;
    const spot = n.leaving ? null : pickWander(Math.random, world);
    if (spot) standStill(n, scene, now, spot);
    else crew.delete(n.id);
  }
  // They come in through a door while the forge is quiet, and leave through it.
  const working = [...dwarves.values()].filter((d) => d.state === "work").length;
  const want = apprenticeCount(working, world.room);
  for (let i = 0; i < 2; i++) {
    const n = crew.get(i);
    const door = doors[i % doors.length];
    if (!door) break;
    if (i < want && (!n || n.leaving)) {
      const fresher = newWalker(i, true, now, door);
      crew.set(i, fresher);
      const spot = pickWander(Math.random, world) ?? door;
      if (still) standStill(fresher, scene, now, spot);
      else sendOff(fresher, scene, lay, now, [{ ...spot, stay: 1500 }], door);
    } else if (i >= want && n && !n.leaving) {
      n.leaving = true;
      if (still) crew.delete(i);
      else sendOff(n, scene, lay, now, [door]);
    }
  }
  for (const n of crew.values()) {
    // Standing still: whoever was on the way stays where they are.
    if (still && n.route?.steps.length) standStill(n, scene, now, n.at);
    if (still || !n.route || !routeAt(n.route, now).done) continue;
    if (n.leaving) {
      crew.delete(n.id);
      continue;
    }
    // Now and then two meet for a chat; otherwise an errand.
    const mate = [...crew.values()].find(
      (o) => o !== n && !o.leaving && fresh(o, scene) && o.route?.steps.at(-1)?.talk === undefined,
    );
    if (mate && Math.random() < 0.3) {
      const [a, b] = meetUp(Math.random, world, n.at, mate.at);
      sendOff(n, scene, lay, now, [a]);
      sendOff(mate, scene, lay, now, [b]);
    } else sendOff(n, scene, lay, now, pickErrand(Math.random, world));
  }

  // The cat sleeps in its basket, and now and then strolls off for a nap elsewhere and back.
  const rug = world.spots.rug[0];
  if (!rug) {
    cat = null;
    return;
  }
  if (!cat || !fresh(cat, scene) || (still && cat.route.steps.length)) {
    cat = {
      purr: -Infinity,
      rest: Infinity,
      home: true,
      at: rug,
      route: { t0: now, from: rug, steps: [], gen: scene.gen },
    };
  }
  const at = routeAt(cat.route, now, CAT_SPEED);
  if (at.done && cat.rest === Infinity) cat.rest = now + 20_000 + Math.random() * 40_000;
  if (!still && at.done && now >= cat.rest) {
    const to = cat.home ? pickWander(Math.random, world) : rug;
    if (to)
      cat.route = {
        t0: now,
        from: cat.at,
        steps: walkVia(world, cat.at, [to]),
        gen: scene.gen,
        speed: CAT_SPEED,
      };
    cat.home = !cat.home;
    cat.rest = Infinity;
  }
}

const doorOf = (lay: SceneLayout, slot: number) =>
  lay.doors[slotPlace(slot).side] ?? { x: 0, y: 0 };

/**
 * Where a dwarf is now: on the scene's walk in from the door to its anvil (or back out) over
 * WALK_MS. One that leaves while away from its anvil walks out from there.
 */
function positionOf(d: Walker, scene: Scene, lay: SceneLayout, now: number, still: boolean) {
  const k = still ? 1 : Math.min(1, (now - d.t0) / WALK_MS);
  let line: readonly Point[] = lay.entries[d.slot] ?? [];
  if (d.phase === "out" && d.from) {
    if (d.out?.gen !== scene.gen) {
      d.out = {
        gen: scene.gen,
        line: [d.from, ...walkVia(lay.world, d.from, [doorOf(lay, d.slot)])],
      };
    }
    line = d.out.line;
  } else if (d.phase === "out") line = line.toReversed();
  if (d.phase === "in" && k >= 1) d.phase = "at";
  if (d.phase === "out" && k >= 1) d.gone = true;
  return pointAlong(line, k);
}
/** Where a walker is and how it stands: on its route, else at or on the way to its anvil. */
function placeOf(
  d: Walker,
  scene: Scene,
  lay: SceneLayout,
  now: number,
  still: boolean,
): RoutePlace {
  if (d.route) {
    const at = routeAt(d.route, now, d.route.speed);
    if (!at.done || d.apprentice) return at;
    d.route = null;
  }
  const at = positionOf(d, scene, lay, now, still);
  const walking = d.phase !== "at";
  const dir = walking && at.dir ? at.dir : (lay.anvils[d.slot]?.dir ?? 1);
  return { x: at.x, y: at.y, dir, walking, act: null, carry: false, done: false };
}
/** Its pose: what the route says, a speech bubble on its turn in a chat, and a reaction to a click. */
function poseOf(d: Walker, at: RoutePlace, now: number): Pose {
  const beat = Math.floor(now / CHAT_BEAT_MS);
  let icon: Icon | null = null;
  if (at.talk !== undefined && (beat + at.talk) % 2 === 0)
    icon = CHAT_ICONS[Math.floor(hash(beat, d.id) * CHAT_ICONS.length)] ?? null;
  const pose = { walking: at.walking, act: at.act as string | null, carry: at.carry, icon, hop: 0 };
  const k = d.react ? (now - d.react.t0) / REACT_MS : 1;
  if (d.react && k < 1) {
    if (d.react.kind === "jump")
      Object.assign(pose, { hop: Math.round(Math.sin(Math.PI * k) * 4), icon: "bang" });
    else Object.assign(pose, { act: "cheer", icon: "mug" });
  }
  return pose;
}
/** A shower of sparks; a dwarf's strike makes a small one, a click a bigger one. */
function burst(scene: SceneKind, x: number, y: number, n: number, seed: number, power = 1) {
  for (let i = 0; i < n; i++)
    sparks.push({
      scene,
      x,
      y,
      vx: (hash(seed, i) - 0.5) * 3 * power,
      vy: -1 - hash(i, seed) * 2 * power,
      life: Math.round(4 * power),
    });
}

function paintScene(scene: Scene, frame: number, now: number, still: boolean) {
  if (!scene.canvas || scene.w <= 1) return;
  if (scene.dirty || !scene.lay) rebuild(scene);
  const lay = scene.lay;
  const g = scene.art.getContext("2d");
  if (!lay || !g) return;
  g.drawImage(scene.bg, 0, 0);
  if (scene.plan) paintRoomFrame(g, scene.w, scene.h, scene.top, scene.plan, frame, lit);
  else paintStripFrame(g, scene.w, lay, frame, lit);
  propFrames(g, lay.props, scene.marks.torch, frame, lit);
  for (const layer of current.layers) layer.frame?.(g, scene, frame);
  life(scene, lay, now, still);

  type Placed =
    | { readonly d: Walker; readonly at: RoutePlace }
    | { readonly d: null; readonly at: RoutePlace };
  const walkers: Placed[] = [...dwarves.values(), ...leaving, ...crew.values()].map((d) => ({
    d,
    at: placeOf(d, scene, lay, now, still),
  }));
  if (cat) walkers.push({ d: null, at: routeAt(cat.route, now, cat.route.speed) });
  walkers.sort((a, b) => a.at.y - b.at.y);
  // What is where this frame, front last, for hovers and clicks.
  scene.actors = [];
  for (const { d, at } of walkers) {
    const x = Math.round(at.x);
    const y = Math.round(at.y);
    if (d === null) {
      if (!cat) continue;
      cat.at = { x, y };
      drawCat(g, x, y, at.walking, at.dir, frame, now - cat.purr);
      scene.actors.push({ kind: "cat", ref: cat, x0: x - 5, y0: y - 6, x1: x + 5, y1: y });
      continue;
    }
    d.at = { x, y };
    const anvil = d.apprentice ? undefined : lay.anvils[d.slot];
    if (anvil && d.phase === "at" && !d.route && d.state === "work")
      drawAnvil(g, anvil.x, anvil.y, true, frame);
    const pose = poseOf(d, at, now);
    const strike = drawDwarf(g, d, x, y, frame, at.dir, pose);
    if (strike && !still) burst(scene.kind, strike.x, strike.y, 5, frame);
    scene.actors.push({
      kind: "dwarf",
      ref: d,
      x0: x - 5,
      y0: y - DWARF.length - current.lift - (pose.hop ?? 0),
      x1: x + 5,
      y1: y,
    });
  }
  sparks = sparks.filter((s) => s.life > 0);
  for (const s of sparks) {
    if (s.scene !== scene.kind) continue;
    rect(g, s.x, s.y, 1, 1, s.life > 2 ? C.ember : C.lava);
    s.x += s.vx;
    s.y += s.vy;
    s.vy += 0.6;
    s.life--;
  }
  // Embers drifting up.
  if (
    !still &&
    hash(frame, scene.w) > 0.5 &&
    embers.filter((e) => e.scene === scene.kind).length < 18
  )
    embers.push({
      scene: scene.kind,
      x: hash(frame, 3) * scene.w,
      y: scene.h - 4,
      vx: (hash(frame, 5) - 0.5) * 0.6,
      life: 30 + hash(frame, 7) * 30,
    });
  embers = embers.filter((e) => e.life > 0 && e.y > 0);
  for (const e of embers) {
    if (e.scene !== scene.kind) continue;
    rect(g, e.x, e.y, 1, 1, e.life % 6 < 3 ? C.lavaL : C.lava);
    e.x += e.vx;
    e.y -= 0.7;
    e.life--;
  }
  // Snow, leaves, confetti and the like fall in front of everything.
  for (const layer of current.layers) layer.fx?.(g, scene, frame);
  if (scene.kind === "strip" && extra && !onBoard) {
    g.font = "7px monospace";
    g.fillStyle = C.white;
    g.fillText(`+${extra}`, scene.w - 30, 10);
  }
  leaving = leaving.filter((d) => !d.gone);
  present(scene, now);
}

function present(scene: Scene, now: number) {
  const { ctx, canvas } = scene;
  if (!ctx || !canvas) return;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(scene.art, 0, 0, scene.w * scene.scale, scene.h * scene.scale);
  if (scene.fade) {
    const k = (now - scene.fade.t0) / FADE_MS;
    if (k < 1) {
      ctx.globalAlpha = 1 - k;
      ctx.drawImage(scene.fade.image, 0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 1;
    } else scene.fade = null;
  }
  scene.painted = true;
}

/** A theme change crossfades: each painted scene's last frame fades out over the new one. */
function fadeOut(now: number) {
  if (reducedMotion() || document.visibilityState !== "visible") return;
  for (const scene of shownScenes()) {
    if (!scene.canvas || !scene.painted) continue;
    const image = document.createElement("canvas");
    image.width = scene.canvas.width;
    image.height = scene.canvas.height;
    image.getContext("2d")?.drawImage(scene.canvas, 0, 0);
    scene.fade = { image, t0: now };
  }
  wakeUntil = Math.max(wakeUntil, now + FADE_MS);
}

// It runs only while a canvas is mounted, the window is visible, motion is allowed and something
// moves: dwarves at work or walking out, or a click's sparks and a theme's crossfade for a moment.
// Otherwise each change paints one still frame and nothing is scheduled. While it runs it wakes
// once per frame (setTimeout, then requestAnimationFrame), not on every display refresh.

let raf = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let motionQuery: MediaQueryList | null = null;
const reducedMotion = () =>
  (motionQuery ??= window.matchMedia("(prefers-reduced-motion: reduce)")).matches;
const moving = (now: number) =>
  !reducedMotion() && (dwarves.size > 0 || leaving.length > 0 || now < wakeUntil);

function kick() {
  if (raf || timer !== undefined || !shownScenes().length) return;
  raf = requestAnimationFrame(tick);
}
function tick(now: number) {
  raf = 0;
  const shown = shownScenes();
  if (!shown.length || document.visibilityState !== "visible") return;
  const animate = moving(now);
  for (const scene of shown) paintScene(scene, Math.floor(now / FRAME_MS), now, !animate);
  if (animate)
    timer = setTimeout(() => {
      timer = undefined;
      kick();
    }, FRAME_MS);
}

let listening = false;
function listen() {
  const want = shownScenes().length > 0;
  if (want === listening) {
    if (want) kick();
    return;
  }
  listening = want;
  const method = want ? "addEventListener" : "removeEventListener";
  document[method]("visibilitychange", kick);
  (motionQuery ??= window.matchMedia("(prefers-reduced-motion: reduce)"))[method]("change", kick);
  if (want) kick();
  else {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    raf = 0;
    timer = undefined;
  }
}

// Hover a dwarf, the cat or the barrel for a label; click a dwarf (it jumps or cheers), the cat
// (it purrs, maybe moves), the barrel (someone comes for a drink), an anvil or the furnace
// (sparks). With reduced motion, only the labels.

function hitAt(kind: SceneKind, clientX: number, clientY: number) {
  const scene = scenes[kind];
  const box = scene?.canvas?.getBoundingClientRect();
  if (!scene?.lay || !box?.width || !box.height) return null;
  const x = ((clientX - box.left) * scene.w) / box.width;
  const y = ((clientY - box.top) * scene.h) / box.height;
  const inside = (b: Box) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
  const actor = scene.actors.toReversed().find(inside);
  if (actor) return { scene, actor, hit: null };
  const hit = scene.hits.find(inside);
  return hit ? { scene, actor: null, hit } : null;
}

function dwarfLabel(d: Walker) {
  if (d.apprentice) return m(LABELS.apprentice);
  const title = d.title;
  if (d.route) return m(msg`${{ title }} · on a break`);
  return d.state === "ask" ? m(msg`${{ title }} · needs you`) : m(msg`${{ title }} · at work`);
}

/** What the pointer is over: whether it is something to click, and its label. */
export function hoverAt(kind: SceneKind, clientX: number, clientY: number) {
  const found = hitAt(kind, clientX, clientY);
  if (!found) return { hot: false, label: null };
  const { actor, hit } = found;
  const label =
    actor?.kind === "cat"
      ? m(LABELS.cat)
      : actor?.kind === "dwarf"
        ? dwarfLabel(actor.ref)
        : hit?.kind === "ale"
          ? m(LABELS.ale)
          : null;
  return { hot: true, label };
}

/** Someone comes for a drink: an apprentice first, else a working dwarf at its anvil. */
function fetchDrink(scene: Scene, lay: SceneLayout, now: number) {
  const n = [...crew.values()].find((o) => !o.leaving && fresh(o, scene));
  const ale = n && nearest(lay.world.spots.ale, n.at);
  if (n && ale) {
    sendOff(n, scene, lay, now, [{ ...ale, stay: 3500, act: "drink" }]);
    return;
  }
  const d = [...dwarves.values()].find((o) => o.phase === "at" && o.state === "work" && !o.route);
  if (d) startBreak(d, scene, lay, now);
}

export function clickAt(kind: SceneKind, clientX: number, clientY: number) {
  if (reducedMotion()) return;
  const found = hitAt(kind, clientX, clientY);
  const lay = found?.scene.lay;
  if (!found || !lay) return;
  const now = performance.now();
  const { scene, actor, hit } = found;
  if (actor?.kind === "dwarf")
    actor.ref.react = { t0: now, kind: Math.random() < 0.5 ? "jump" : "cheer" };
  else if (actor?.kind === "cat") {
    actor.ref.purr = now;
    if (Math.random() < 0.5 && actor.ref.rest !== Infinity) actor.ref.rest = now;
  } else if (hit?.kind === "ale") fetchDrink(scene, lay, now);
  else if (hit)
    burst(
      kind,
      (hit.x0 + hit.x1) / 2,
      hit.y0 + 2,
      hit.kind === "forge" ? 24 : 12,
      Math.floor(now),
      1.6,
    );
  wakeUntil = Math.max(wakeUntil, now + WAKE_MS);
  kick();
}
