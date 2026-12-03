// The characters: each one drawn from its look as an HD sprite (people-hd/), posed by its state,
// with a marker or a thought bubble above its head for that state. `paintCharacter` is the only
// thing that draws one.
import type { Look } from "@t3tools/contracts";

import type { Direction, Point } from "../model/geometry.ts";
import { hashOf } from "../model/hash.ts";
import { idleLifeAt, type IdleLife } from "../model/idle.ts";
import type { CharacterState } from "../model/presence.ts";
import { sleepLifeAt, type SleepLife } from "../model/sleep.ts";
import { bubbleCanvas, calloutBubbleAt, sleepBubbleAt, snotCanvas, type Snot } from "./bubble.ts";
import { ANCHOR, drawHd, hdHeight, type Pose, type Posture } from "./people-hd/sprite.ts";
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
    droop: 0,
    onDesk: false,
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
  /** When it took on its state, on the frames' clock: how long it has slept, when a bubble pops. */
  readonly since: number;
  /** Seated at a desk, where a sleeper puts its head on its arms. */
  readonly atDesk: boolean;
  readonly reducedMotion: boolean;
}

/** How a seated sleeper sleeps now; null for anyone awake or walking. */
export function sleepOf(state: CharacterState, motion: Motion): SleepLife | null {
  if (motion.walked !== null || (state !== "sleeping" && state !== "resting")) return null;
  return sleepLifeAt(motion.key, motion.since, motion.time, motion.atDesk, motion.reducedMotion);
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
 * while it waits on the user, smiles once finished and sleeps (sleepOf) while asleep.
 * Besides, it breathes and blinks; idle at its desk it now and then glances aside, sips its coffee
 * or stretches. Reduced motion keeps all of that still.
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
      droop: 0,
      onDesk: false,
      blinking: life.blinking,
      breathing: false,
    };
  }
  const typing = state === "working";
  const idle = state === "idle" ? life.gesture : "none";
  const sleep = sleepOf(state, motion);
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
    asleep: sleep?.asleep ?? false,
    droop: sleep?.droop ?? 0,
    onDesk: sleep?.onDesk ?? false,
    blinking: life.blinking || idle === "stretch",
    breathing: sleep?.onDesk ? sleep.breathingIn : !typing && life.breathing,
  };
}

/* The markers above a head */

/** The states shown by a boxed mark; the others but idle get a thought bubble instead. */
const MARKS: Partial<
  Record<CharacterState, { readonly ink: string; readonly rows: readonly string[] }>
> = {
  working: { ink: "#5b8def", rows: [".......", ".......", ".x.x.x.", "......."] },
  error: { ink: "#ef4f6a", rows: [".x...x.", "..x.x..", "...x...", "..x.x..", ".x...x."] },
  finished: { ink: "#3dbb8c", rows: [".....x.", "....x..", ".x.x...", "..x...."] },
};

const marks = new Map<CharacterState, HTMLCanvasElement>();

function markOf(state: CharacterState): HTMLCanvasElement | null {
  const mark = MARKS[state];
  if (!mark) return null;
  let canvas = marks.get(state);
  if (!canvas) {
    const grid = new PixelGrid(0, 0, 11, mark.rows.length + 4);
    grid.rect(1, 1, 9, mark.rows.length + 2, C.cursor);
    grid.pattern(2, 2, mark.rows, { x: mark.ink });
    grid.outline(C.outline);
    canvas = gridCanvas(grid);
    marks.set(state, canvas);
  }
  return canvas;
}

type MarkerMotion = Pick<Motion, "key" | "time" | "since" | "reducedMotion">;

function markerOf(state: CharacterState, motion: MarkerMotion): HTMLCanvasElement | null {
  if (state === "sleeping" || state === "resting") {
    const bubble = sleepBubbleAt(motion.key, motion.time, motion.reducedMotion);
    return bubble && bubbleCanvas(bubble);
  }
  if (state === "question" || state === "permission") {
    const callout = state === "question" ? "question" : "exclaim";
    return bubbleCanvas(calloutBubbleAt(callout, motion.since, motion.time, motion.reducedMotion));
  }
  return markOf(state);
}

/** The marker of a state over a head whose top is at `top`; nothing for an idle character. */
export function paintMarker(
  context: CanvasRenderingContext2D,
  state: CharacterState,
  feet: Point,
  top: number,
  motion: MarkerMotion,
) {
  const marker = markerOf(state, motion);
  if (!marker) return;
  context.drawImage(
    marker,
    Math.round(feet.x) - Math.floor(marker.width / 2),
    Math.round(top) - marker.height - 1,
  );
}

/** Where the snot bubble hangs, in art pixels facing right: by the nose, or from behind by the head. */
const SNOT_AT = { front: { x: 17, y: 23 }, back: { x: 22, y: 22 } } as const;

/** A sleeper's snot bubble, its head on its arms at a desk, its hips at `feet`. */
export function paintSnot(
  context: CanvasRenderingContext2D,
  snot: Snot,
  direction: Direction,
  feet: Point,
) {
  const sprite = snotCanvas(snot);
  const at = SNOT_AT[direction.startsWith("up") ? "back" : "front"];
  const x = direction.endsWith("left") ? 2 * ANCHOR.x - 1 - at.x : at.x;
  context.drawImage(
    sprite,
    Math.round(feet.x) + x - ANCHOR.x - Math.floor(sprite.width / 2),
    Math.round(feet.y) + at.y - ANCHOR.sit - sprite.height,
  );
}
