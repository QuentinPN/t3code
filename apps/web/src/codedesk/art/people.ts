// The characters: each one drawn from its look as an HD sprite (people-hd/), posed by its state,
// with a marker above its head for that state. `paintCharacter` is the only thing that draws one.
import type { Look } from "@t3tools/contracts";

import type { Direction, Point } from "../model/geometry.ts";
import { hashOf } from "../model/hash.ts";
import { idleLifeAt, type IdleLife } from "../model/idle.ts";
import type { CharacterState } from "../model/presence.ts";
import { drawHd, hdHeight, type Pose, type Posture } from "./people-hd/sprite.ts";
import { OFFICE_PALETTE as C } from "./palettes/office.ts";
import { PixelGrid, gridCanvas } from "./pixels.ts";

/** How wide a figure is to the pointer, in room pixels. */
export const FIGURE_WIDTH = 22;

/** How far above its feet (standing) or hips (seated) a figure's top is, in room pixels. */
export const figureHeight = (look: Look, posture: Posture) =>
  hdHeight(look, {
    direction: "down-right",
    posture,
    step: 0,
    gesture: "none",
    smiling: false,
    asleep: false,
    blinking: false,
    breathing: false,
  });

export type Highlight = "none" | "hover" | "selected";

/** Draws a character with its feet (standing) or hips (seated) at `feet`, in the room's pixels. */
export function paintCharacter(
  context: CanvasRenderingContext2D,
  character: { readonly look: Look },
  pose: Pose,
  feet: Point,
  highlight: Highlight = "none",
) {
  if (highlight === "selected") {
    context.fillStyle = C.plateHover;
    context.fillRect(Math.round(feet.x) - 7, Math.round(feet.y) + 1, 14, 1);
  }
  drawHd(context, character.look, pose, feet.x, feet.y, highlight === "none" ? null : C.hover);
}

/* How a character is posed */

/** How long each typing frame lasts: a little over three frames a second. */
const TYPING_BEAT_MS = 300;

/** Which hand is up for a typing character at `time`: each one keeps its own beat. */
function typingStep(key: string, time: number, reducedMotion: boolean): 0 | 1 {
  if (reducedMotion) return 0;
  return Math.floor((time + (hashOf(key) % TYPING_BEAT_MS)) / TYPING_BEAT_MS) % 2 === 1 ? 1 : 0;
}

export interface Motion {
  readonly direction: Direction;
  /** Tiles walked so far while walking; null when seated. */
  readonly walked: number | null;
  /** The frame's time, in milliseconds. */
  readonly time: number;
  /** Who it is: their typing and idle life keep their own beat. */
  readonly key: string;
  readonly reducedMotion: boolean;
}

const STILL: IdleLife = { breathing: false, blinking: false, gesture: "none" };

const GLANCED: Readonly<Record<Direction, Direction>> = {
  "up-right": "up-left",
  "up-left": "up-right",
  "down-right": "down-left",
  "down-left": "down-right",
};

/**
 * How a character sits or walks in a state. Seated it types while its thread works, raises an arm
 * while it waits on the user, smiles once finished and sleeps with its head down while asleep.
 * Besides, it breathes and blinks; idle or asleep at its desk it now and then glances aside, sips
 * its coffee or stretches (waking for it). Reduced motion keeps all of that still.
 */
export function poseOf(state: CharacterState, motion: Motion): Pose {
  const { direction, walked } = motion;
  const life = motion.reducedMotion ? STILL : idleLifeAt(motion.key, motion.time);
  if (walked !== null) {
    return {
      direction,
      posture: "walk",
      step: Math.floor(walked * 2) % 2 === 1 ? 1 : 0,
      gesture: "none",
      smiling: false,
      asleep: false,
      blinking: life.blinking,
      breathing: false,
    };
  }
  const typing = state === "working";
  const asleep = state === "sleeping" || state === "resting";
  const idle =
    state === "idle" || (state === "sleeping" && life.gesture === "stretch")
      ? life.gesture
      : "none";
  return {
    direction: idle === "glance" ? GLANCED[direction] : direction,
    posture: "sit",
    step: typing ? typingStep(motion.key, motion.time, motion.reducedMotion) : 0,
    gesture: typing
      ? "typing"
      : state === "permission" || state === "question"
        ? "raising"
        : idle === "stretch"
          ? "stretching"
          : idle === "sip"
            ? "sipping"
            : "none",
    smiling: state === "finished",
    asleep: asleep && idle !== "stretch",
    blinking: life.blinking || idle === "stretch",
    breathing: !typing && life.breathing,
  };
}

/* The markers above a head */

const MARKER_INK: Readonly<Record<CharacterState, string | null>> = {
  working: "#5b8def",
  permission: "#f5b84a",
  question: "#5b8def",
  error: "#ef4f6a",
  finished: "#3dbb8c",
  idle: null,
  sleeping: "#8f7fc0",
  resting: "#8f7fc0",
};

const MARKER_ROWS: Readonly<Record<CharacterState, readonly string[]>> = {
  working: [".......", ".......", ".x.x.x.", "......."],
  permission: ["...x...", "...x...", "...x...", ".......", "...x..."],
  question: ["..xxx..", ".....x.", "...xx..", ".......", "...x..."],
  error: [".x...x.", "..x.x..", "...x...", "..x.x..", ".x...x."],
  finished: [".....x.", "....x..", ".x.x...", "..x...."],
  idle: [],
  sleeping: ["xxx....", "..x.xxx", ".x....x", "xxx..x.", "....xxx"],
  resting: ["xxx....", "..x.xxx", ".x....x", "xxx..x.", "....xxx"],
};

const markers = new Map<CharacterState, HTMLCanvasElement | null>();

function markerOf(state: CharacterState): HTMLCanvasElement | null {
  if (markers.has(state)) return markers.get(state) ?? null;
  const ink = MARKER_INK[state];
  const rows = MARKER_ROWS[state];
  let canvas: HTMLCanvasElement | null = null;
  if (ink && rows.length > 0) {
    const grid = new PixelGrid(0, 0, 11, rows.length + 4);
    grid.rect(1, 1, 9, rows.length + 2, C.cursor);
    grid.pattern(2, 2, rows, { x: ink });
    grid.outline(C.outline);
    canvas = gridCanvas(grid);
  }
  markers.set(state, canvas);
  return canvas;
}

/** The marker of a state over a head whose top is at `top`; nothing for an idle character. */
export function paintMarker(
  context: CanvasRenderingContext2D,
  state: CharacterState,
  feet: Point,
  top: number,
) {
  const marker = markerOf(state);
  if (!marker) return;
  context.drawImage(marker, Math.round(feet.x) - 5, Math.round(top) - marker.height - 1);
}
