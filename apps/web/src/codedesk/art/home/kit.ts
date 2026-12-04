// Derived from OpenSpace src/room/cozy/home/kit.ts (MIT, see ../../NOTICE): what the user's homes
// share. What a home is made of, the furniture more than one of them has, and what moves on their
// screens.
import type { RoomLayout } from "../../model/layouts.ts";
import { iso, type Footprint, type Place } from "../../model/geometry.ts";
import {
  hash,
  type MotionLayer,
  type SkyLife,
  type SkyLives,
  type WallRect,
} from "../ambiances/motion.ts";
import type { WallClock } from "../clock.ts";
import {
  CODE_LINES,
  OFFICE_SKY_LIFE,
  ob,
  paintChairSeat,
  paintDrawers,
  paintMonstera,
  paintWallBoxes,
  type Standing,
} from "../decor.ts";
import type { CozyTime, Lighting, Outside } from "../light.ts";
import { OFFICE_PALETTE as C } from "../palettes/office.ts";
import { HOME_PALETTE as H } from "../palettes/home.ts";
import {
  hexFrom,
  onLeftFace,
  patchOnLeftFace,
  tint,
  type Painter,
  type PixelGrid,
  type PixelTarget,
  type Tones,
  type Wall,
  wallPatch,
} from "../pixels.ts";

export { hash } from "../ambiances/motion.ts";

/** Where someone sits or lies: on the floor at (u, v), `z` pixels up. */
export interface HomeSeat {
  readonly u: number;
  readonly v: number;
  readonly z: number;
}

/** A screen: on the face v = `v`, from u `ua` to `ub`, from `za` to `zb` pixels up. */
export interface Screen {
  readonly v: number;
  readonly ua: number;
  readonly ub: number;
  readonly za: number;
  readonly zb: number;
}

/** Where the team's video call shows: on `screen` from u `ua` to its end, in tiles. */
export interface CallSpot {
  readonly screen: Screen;
  readonly ua: number;
  readonly columns: number;
  readonly rows: number;
}

/**
 * What moves in a home besides its screens, drawn each frame over its cached art and behind the
 * people: on layers taking only the art's cells in their mask's colours (`view`: its sky and stars
 * as drawn, inside `glass`), painting what the light leaves as it is or something see-through; on
 * `air` anywhere, through the home's light. The same frame draws the same pixels.
 */
export interface HomeMotion<Layer extends string = string> {
  readonly masks: Readonly<Record<Exclude<Layer, "view">, readonly string[]>>;
  paint(
    layers: Readonly<Record<Layer, MotionLayer>>,
    air: PixelTarget,
    frame: number,
    time: CozyTime,
  ): void;
}

/** One of the user's homes, drawn at its own mood and lit for the hour from it. */
export interface HomeDesign {
  readonly id: string;
  /** Where things stand and where the user may sit, their desk first; no door, the user is home. */
  readonly layout: RoomLayout;
  /** Its light at `outside.mood`, the hour it is drawn at. */
  readonly lighting: Lighting;
  /** What its window shows, as drawn: it follows the hour. */
  readonly outside: Outside;
  /** The colours that shine by themselves: never darkened by the light. */
  readonly glow: readonly string[];
  readonly clock: WallClock;
  /** The screens on the desk, plain in its art: lines of code scroll on them. */
  readonly screens: readonly Screen[];
  readonly call: CallSpot;
  /** Where the user's pet sleeps between its walks round the home. */
  readonly petBed: HomeSeat;
  /** The user's computer, as `paint` draws it on their desk: what a hover outlines. */
  readonly pc: Painter;
  /** A free corner of its floor, for a festival's tree, pumpkins or balloons. */
  readonly festiveSpot: { readonly u: number; readonly v: number };
  /** Where a cake stands on the desk on the user's birthday. */
  readonly treat: HomeSeat;
  /** Its floor, its walls and what hangs on them or lies flat. */
  paint(grid: PixelGrid): void;
  /** What stands on its floor, painted over it in this order: hiding whoever walks behind it. */
  readonly standing: readonly Standing[];
  /** The back of the user's chair, behind them: drawn in front of them, with the people. */
  readonly chairBack?: Painter;
  /** Its window's glass, round its view: the view's motion is drawn there only. */
  readonly glass?: WallRect;
  readonly motion?: HomeMotion;
}

/** What of a home's view its motion is drawn over (the `view` layer): its sky and stars, as drawn. */
export const viewColours = (outside: Outside): readonly string[] => [
  ...outside.sky,
  ...(outside.stars ?? []),
];

/**
 * What passes in a home's window at each hour: `own` (in its palette) at the mood it is drawn at,
 * the offices' at the others, whose sky showOutside gives it then.
 */
export function homeSkyLives(outside: Outside, own: Omit<SkyLife, "over">): SkyLives {
  const over = viewColours(outside);
  const at = (time: CozyTime): SkyLife => ({
    ...(time === outside.mood ? own : OFFICE_SKY_LIFE[time]),
    over,
  });
  return { day: at("day"), dusk: at("dusk"), night: at("night") };
}

/**
 * A city's dark windows (`size` square at each spot) lighting up a while now and then, each on
 * its own; where `layer` has its walls only.
 */
export function cityLights(
  layer: MotionLayer,
  wall: Wall,
  spots: readonly (readonly [a: number, z: number])[],
  size: number,
  colour: string,
  frame: number,
) {
  for (let index = 0; index < spots.length; index++) {
    const [a, z] = spots[index]!;
    if (hash(index, (frame + index * 37) >> 7) < 0.14)
      wallPatch(layer, wall, a, a + size, z, z + size, colour);
  }
}

/** A home's plan: what stands on its floor, the user's desk at `seat`, where else they may sit. */
export const homeLayout = (
  seat: HomeSeat,
  furniture: readonly Footprint[],
  others: readonly Place[],
): RoomLayout => ({
  furniture,
  seats: [],
  spots: [{ u: seat.u, v: seat.v, direction: "up-right", lift: seat.z }, ...others],
  desks: [],
  couches: [],
  door: null,
});

/** Every colour of a palette group (strings, lists of them, groups of them): a home's glow. */
export function coloursOf(group: unknown): string[] {
  if (typeof group === "string") return [group];
  if (group && typeof group === "object") return Object.values(group).flatMap(coloursOf);
  return [];
}

function hueHex(hue: number, saturation: number, lightness: number): string {
  const s = saturation / 100;
  const l = lightness / 100;
  const chroma = s * Math.min(l, 1 - l);
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12;
    return 255 * (l - chroma * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return hexFrom([channel(0), channel(8), channel(4)]);
}

/** The rainbow in `steps` colours at a saturation and lightness: a gaming light's cycle. */
export const rainbow = (
  { saturation, lightness }: { readonly saturation: number; readonly lightness: number },
  steps = 24,
) =>
  Array.from({ length: steps }, (_, step) => hueHex((step * 360) / steps, saturation, lightness));

/** The colour of a rainbow `cycle` at `hue` degrees. */
export const hueOf = (cycle: readonly string[], hue: number) =>
  cycle[Math.floor((((hue % 360) + 360) % 360) / (360 / cycle.length))] ?? C.cursor;

/** A screen at work up to `end`: lines of code going up, a cursor blinking. */
export function paintScreen(target: PixelTarget, screen: Screen, frame: number, end = screen.ub) {
  if (end - screen.ua <= 6) return;
  const scroll = Math.floor(frame / 6);
  const count = Math.floor((screen.zb - 3 - screen.za) / 2) + 1;
  const lineAt = (row: number) => CODE_LINES[(scroll + row) % CODE_LINES.length] ?? [];
  for (let row = 0; row < count; row++) {
    const z = screen.zb - 2 - row * 2;
    for (const [indent, length, colour] of lineAt(row)) {
      const a0 = screen.ua + 1 + indent;
      const a1 = Math.min(end - 1, a0 + length);
      if (a1 > a0) onLeftFace(target, screen.v, a0, a1, z, C.code[colour] ?? C.cursor);
    }
  }
  if (!((frame >> 3) & 1)) return;
  const last = lineAt(count - 1).reduce(
    (most, [indent, length]) => Math.max(most, indent + length),
    0,
  );
  const a0 = Math.min(end - 3, screen.ua + 2 + last);
  onLeftFace(target, screen.v, a0, a0 + 2, screen.zb - 2 - (count - 1) * 2, C.cursor);
}

/** What a screen at work shines in. */
export const SCREEN_COLOURS: readonly string[] = [H.screen, H.webcam.on, ...C.code, C.cursor];

/** The two back walls, `cap` on their tops and ends. */
export function walls(grid: PixelGrid, left: string, right: string, cap: string) {
  paintWallBoxes(grid, {
    left,
    right,
    capTop: cap,
    capLeft: tint(cap, 0.9),
    capRight: tint(cap, 0.84),
  });
}

/** A round rug at (u, v): its rings, from the edge in, and two rings of dots. */
export function roundRug(
  grid: PixelGrid,
  u: number,
  v: number,
  rx: number,
  ry: number,
  rings: readonly [string, string, string, string],
  dots: string,
) {
  const { x, y } = iso(u, v);
  grid.ellipse(x, y + 1, rx, ry, tint(rings[0], 0.85));
  grid.ellipse(x, y, rx, ry, rings[0]);
  grid.ellipse(x, y, rx - 1.6, ry - 1, rings[1]);
  grid.ellipse(x, y, rx * 0.74, ry * 0.74, rings[2]);
  grid.ellipse(x, y, rx * 0.46, ry * 0.46, rings[3]);
  for (let index = 0; index < 32; index++) {
    const angle = (index / 32) * Math.PI * 2;
    grid.set(
      Math.round(x + Math.cos(angle) * rx * 0.86),
      Math.round(y + Math.sin(angle) * ry * 0.86),
      dots,
    );
  }
  for (let index = 0; index < 18; index++) {
    const angle = (index / 18) * Math.PI * 2;
    grid.set(
      Math.round(x + Math.cos(angle) * rx * 0.6),
      Math.round(y + Math.sin(angle) * ry * 0.6),
      dots,
    );
  }
}

/** A table on four legs, its top `top` pixels up. */
export function desk(
  grid: PixelGrid,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  top: number,
  tones: Tones,
  legs: Tones,
  legWidth = 2,
) {
  for (const [lu, lv] of [
    [u0 + 1, v0 + 1],
    [u1 - 1 - legWidth, v0 + 1],
    [u0 + 1, v1 - 1 - legWidth],
    [u1 - 1 - legWidth, v1 - 1 - legWidth],
  ] as const) {
    ob(grid, lu, lu + legWidth, lv, lv + legWidth, 0, top - 3, legs);
  }
  ob(grid, u0, u1, v0, v1, top - 3, 3, tones, tint(tones[0], 1.06));
}

/** The screen of a monitor from u0 to u1 whose front is the plane v = v1, on a desk `z0` up. */
export const screenOf = (
  u0: number,
  u1: number,
  v1: number,
  z0: number,
  height: number,
): Screen => ({
  v: v1,
  ua: u0 + 1,
  ub: u1 - 1,
  za: z0 + 5,
  zb: z0 + 3 + height,
});

export function monitor(
  grid: PixelGrid,
  u0: number,
  u1: number,
  v1: number,
  z0: number,
  height: number,
  tones: Tones,
  stand: Tones,
) {
  const middle = (u0 + u1) >> 1;
  const screen = screenOf(u0, u1, v1, z0, height);
  ob(grid, middle - 4, middle + 4, v1 - 7, v1 - 1, z0, 1, stand);
  ob(grid, middle - 1, middle + 1, v1 - 5, v1 - 3, z0 + 1, 4, stand);
  ob(grid, u0, u1, v1 - 2, v1, z0 + 4, height, tones, tint(tones[0], 1.05));
  patchOnLeftFace(grid, v1, screen.ua, screen.ub, screen.za, screen.zb, H.screen);
}

/** A webcam on top of a monitor, its light on: the call is live. */
export function webcam(grid: PixelGrid, u: number, v1: number, z: number) {
  ob(grid, u - 2, u + 2, v1 - 3, v1, z, 2, H.webcam.body);
  onLeftFace(grid, v1, u - 1, u, z + 1, H.webcam.lens);
  onLeftFace(grid, v1, u + 1, u + 2, z + 1, H.webcam.on);
}

export const chairSeat = (grid: PixelGrid, { u, v }: HomeSeat, seat: Tones, base: Tones) =>
  paintChairSeat(grid, u, v, seat, base, [tint(base[0], 1.1), base[1], base[2]]);

/** The chair's back, just behind whoever sits there. */
export function chairBack(
  grid: PixelGrid,
  { u, v }: HomeSeat,
  tones: Tones,
  base: Tones,
  z = 12,
  height = 5,
) {
  ob(grid, u + 4, u + 6, v + 5, v + 7, 10, z - 10, base);
  ob(grid, u, u + 11, v + 5, v + 8, z, height, tones, tint(tones[0], 1.06));
}

/** Three drawers, their front the face towards the bottom right. */
export const cabinet = (
  grid: PixelGrid,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  height: number,
  tones: Tones,
) => paintDrawers(grid, { u0, u1, v0, v1, height, tones, face: "right" });

/** The offices' monstera, in a pot of the home's own. */
export const monstera = (grid: PixelGrid, u: number, v: number, pot: Tones) =>
  paintMonstera(grid, u, v, {
    light: pot[0],
    base: pot[1],
    shade: pot[2],
    rim: tint(pot[1], 0.92),
    face: false,
  });
