// Derived from OpenSpace src/room/cozy/home/kit.ts (MIT, see ../../NOTICE): what the user's homes
// share. What a home is made of, and the furniture more than one of them may have.
import type { RoomLayout } from "../../model/layouts.ts";
import { iso } from "../../model/geometry.ts";
import type { WallClock } from "../clock.ts";
import {
  CODE_LINES,
  ob,
  paintChairSeat,
  paintDrawers,
  paintMonstera,
  paintWallBoxes,
} from "../decor.ts";
import type { Lighting } from "../light.ts";
import { OFFICE_PALETTE as C } from "../palettes/office.ts";
import { HOME_PALETTE as H } from "../palettes/home.ts";
import {
  onLeftFace,
  patchOnLeftFace,
  tint,
  type PixelGrid,
  type PixelTarget,
  type Tones,
} from "../pixels.ts";

/** One of the user's homes. Drawn at its own mood, whatever the hour. */
export interface HomeDesign {
  readonly id: string;
  /** Where things stand and where the user may sit; no door, the user is home. */
  readonly layout: RoomLayout;
  readonly lighting: Lighting;
  /** The colours that shine by themselves: never darkened by the light. */
  readonly glow: readonly string[];
  readonly clock: WallClock;
  /** Everything, the floor and the walls first. */
  paint(grid: PixelGrid): void;
}

/** A number in [0, 1) that stays the same for (a, b). */
export function hash(a: number, b: number): number {
  let value = (a * 374761393 + b * 668265263) | 0;
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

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

/** Still lines of code on a screen. */
export function paintScreenCode(target: PixelTarget, screen: Screen) {
  const count = Math.floor((screen.zb - 3 - screen.za) / 2) + 1;
  for (let row = 0; row < count; row++) {
    const line = CODE_LINES[row % CODE_LINES.length] ?? [];
    const z = screen.zb - 2 - row * 2;
    for (const [indent, length, colour] of line) {
      const a0 = screen.ua + 1 + indent;
      const a1 = Math.min(screen.ub - 1, a0 + length);
      if (a1 > a0) onLeftFace(target, screen.v, a0, a1, z, C.code[colour] ?? C.cursor);
    }
  }
}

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

/** A webcam on top of a monitor, its light on. */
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
