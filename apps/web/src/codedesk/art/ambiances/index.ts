// Derived from OpenSpace src/room/cozy/ambiance/index.ts (MIT, see ../../NOTICE): the looks of a
// project room, each in a file of its own registered in AMBIANCES. An ambiance says what its room
// is made of and where; the shared painters draw it and the floor walks it from that alone.
// ambiances.test.ts checks every registered one.
import { DEFAULT_CODEDESK_AMBIANCE } from "@t3tools/contracts";

import type { RoomLayout } from "../../model/layouts.ts";
import type { WallClock } from "../clock.ts";
import type { DeskStyle, OwnLight, Standing } from "../decor.ts";
import type { CozyTime } from "../light.ts";
import type { Painter, PixelGrid } from "../pixels.ts";
import { atelier } from "./atelier.ts";
import { beach } from "./beach.ts";
import { cafe } from "./cafe.ts";
import { cellar } from "./cellar.ts";
import { dungeon } from "./dungeon.ts";
import { forest } from "./forest.ts";
import type { MotionLayer, WallRect } from "./motion.ts";
import { office } from "./office.ts";
import { pirate } from "./pirate.ts";
import { space } from "./space.ts";
import { tokyo } from "./tokyo.ts";

/** A room's light: its floor lamp, what shines while its lights are on, and what always does. */
export interface AmbianceLight extends OwnLight {
  /** Where its floor lamp stands, lit at dusk and at night. */
  readonly lamp: { readonly u: number; readonly v: number };
  /** Besides the screens: never darkened while someone is there. */
  readonly glow: readonly string[];
  /** Never darkened at all, beside the offices' sky: its window's view. */
  readonly sky?: readonly string[];
}

/** What a room's moving decor follows besides the frame: the mood of the hour, its lights. */
export interface AmbianceScene {
  readonly time: CozyTime;
  readonly lit: boolean;
}

/**
 * What moves in a room (the sea, a flame, a neon sign), drawn each frame over its cached art and
 * behind its people, on `Layer`s taking only the art's cells in their mask's colours (`view`: the
 * window's view, `light.sky` inside `glass`). It paints only what the light leaves as it is, or
 * something see-through; the same frame and scene draw the same pixels.
 */
export interface AmbianceMotion<Layer extends string = string> {
  readonly masks: Readonly<Record<Exclude<Layer, "view">, readonly string[]>>;
  paint(layers: Readonly<Record<Layer, MotionLayer>>, frame: number, scene: AmbianceScene): void;
}

export interface AmbianceDesign {
  readonly id: string;
  /** Where things stand, people sit and the door is: its desks, couch and door are drawn there. */
  readonly layout: RoomLayout;
  readonly deskStyle: DeskStyle;
  /** The couch's body, and its front arm (in front of whoever sits at that end). */
  readonly paintCouch: Painter;
  readonly paintCouchArm: Painter;
  readonly paintDoor: Painter;
  readonly paintBoard: Painter;
  readonly clock: WallClock;
  /** The floor, the walls and the window at `time`. */
  paintRoom(grid: PixelGrid, time: CozyTime): void;
  /** Once the board, the door and the clock are up: what hangs in front of them, what lies flat. */
  dress(grid: PixelGrid): void;
  /** What stands on the floor besides the desks, their chairs and the couch. */
  readonly standing: readonly Standing[];
  readonly light: AmbianceLight;
  /** Its window's glass, round its view (`light.sky`): the view's motion is drawn there only. */
  readonly glass?: WallRect;
  readonly motion?: AmbianceMotion;
}

/** The ambiances, by their stable id, in the order a picker offers them. */
export const AMBIANCES = {
  office,
  cafe,
  space,
  tokyo,
  dungeon,
  beach,
  pirate,
  forest,
  cellar,
  atelier,
} as const satisfies Readonly<Record<string, AmbianceDesign>>;
export type AmbianceId = keyof typeof AMBIANCES;
export const DEFAULT_AMBIANCE: AmbianceId = DEFAULT_CODEDESK_AMBIANCE;
export const AMBIANCE_IDS: readonly string[] = Object.keys(AMBIANCES);

const DESIGNS: Readonly<Record<string, AmbianceDesign | undefined>> = AMBIANCES;

/** The ambiance registered as `id`; the default one for an id this build does not draw. */
export const designOf = (id: string): AmbianceDesign => DESIGNS[id] ?? AMBIANCES[DEFAULT_AMBIANCE];
