// Provisional characters: a small pixel figure per thread, its clothes tinted by a stable hash of
// the thread's key, and a marker above its head for its state. `paintCharacter` is the seam the HD
// sprites replace later; nothing else draws a character.
import type { Direction, Point } from "../model/geometry.ts";
import type { CharacterState } from "../model/presence.ts";
import { OFFICE_PALETTE as C } from "./palettes/office.ts";
import { PixelGrid, gridCanvas } from "./pixels.ts";

export interface Pose {
  readonly direction: Direction;
  readonly posture: "sit" | "stand";
  /** Which foot is forward while walking. */
  readonly step: 0 | 1;
  readonly gesture: "none" | "typing" | "raising";
  readonly asleep: boolean;
}

/** A figure's box above its feet, in room pixels. */
export const FIGURE = { width: 14, sitHeight: 24, standHeight: 30 } as const;
export const figureHeight = (posture: Pose["posture"]) =>
  posture === "sit" ? FIGURE.sitHeight : FIGURE.standHeight;

const GRID = { width: 20, height: 36, footX: 10, footY: 34 } as const;
const SKINS = ["#fcd5b4", "#f1c27d", "#e0a174", "#c68642", "#8d5524"] as const;
const HAIRS = ["#3b2620", "#7a4a2e", "#f5c85a", "#d9663b", "#2b2b30", "#9a86d0"] as const;
const HUES = 24;

/** FNV-1a: the same look for a thread on every build. */
function hashOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  return hash >>> 0;
}

interface Look {
  readonly id: string;
  readonly body: string;
  readonly bodyShade: string;
  readonly skin: string;
  readonly hair: string;
}

function lookOf(key: string): Look {
  const hash = hashOf(key);
  const hue = Math.round(((hash % HUES) * 360) / HUES);
  const skin = SKINS[(hash >>> 8) % SKINS.length] ?? SKINS[0];
  const hair = HAIRS[(hash >>> 12) % HAIRS.length] ?? HAIRS[0];
  return {
    id: `${hue}|${skin}|${hair}`,
    body: `hsl(${hue}, 60%, 62%)`,
    bodyShade: `hsl(${hue}, 55%, 46%)`,
    skin,
    hair,
  };
}

const PANTS = "#4a4658";
const EYE = "#2a1c18";

/** The figure facing down-right (or up-right, from behind), its feet at (footX, footY). */
function drawFigure(grid: PixelGrid, look: Look, pose: Pose) {
  const x = GRID.footX;
  const y = GRID.footY;
  const front = pose.direction === "down-right" || pose.direction === "down-left";
  const seated = pose.posture === "sit";
  const hip = seated ? y - 4 : y - 9;
  if (seated) {
    grid.rect(x - 4, y - 4, 9, 3, PANTS);
    grid.rect(x + 3, y - 2, 2, 2, PANTS);
  } else {
    const lift = pose.step === 1 ? 1 : 0;
    grid.rect(x - 3, hip, 2, 9 - lift, PANTS);
    grid.rect(x + 1, hip, 2, 9 - (1 - lift), PANTS);
  }
  const shoulders = hip - 9;
  grid.rect(x - 4, shoulders, 8, 9, look.body);
  grid.rect(x + 2, shoulders, 2, 9, look.bodyShade);
  if (pose.gesture === "raising") {
    grid.rect(x - 5, shoulders + 1, 1, 6, look.body);
    grid.rect(x + 4, shoulders - 6, 1, 7, look.bodyShade);
    grid.set(x + 4, shoulders - 7, look.skin);
  } else if (pose.gesture === "typing") {
    grid.rect(x - 5, shoulders + 1, 1, 4, look.body);
    grid.rect(x + 4, shoulders + 1, 1, 4, look.bodyShade);
    grid.rect(x - 5, shoulders + 5, 2, 1, look.skin);
    grid.rect(x + 3, shoulders + 5, 2, 1, look.skin);
  } else {
    grid.rect(x - 5, shoulders + 1, 1, 7, look.body);
    grid.rect(x + 4, shoulders + 1, 1, 7, look.bodyShade);
  }
  const head = shoulders - 5;
  grid.ellipse(x, head, 5, 5, look.skin);
  grid.ellipse(x, head - 2, 5.2, 3.4, look.hair);
  if (front) {
    grid.rect(x - 5, head - 2, 1, 4, look.hair);
    if (pose.asleep) {
      grid.rect(x - 3, head + 1, 2, 1, EYE);
      grid.rect(x + 1, head + 1, 2, 1, EYE);
    } else {
      grid.set(x - 2, head + 1, EYE);
      grid.set(x + 2, head + 1, EYE);
    }
  } else {
    grid.ellipse(x, head, 5, 4.6, look.hair);
  }
}

interface Sprite {
  readonly canvas: HTMLCanvasElement;
  readonly ring: HTMLCanvasElement;
}

const sprites = new Map<string, Sprite>();

function spriteOf(look: Look, pose: Pose): Sprite {
  const key = `${look.id}|${pose.direction}|${pose.posture}|${pose.step}|${pose.gesture}|${pose.asleep}`;
  let sprite = sprites.get(key);
  if (!sprite) {
    const figure = new PixelGrid(0, 0, GRID.width, GRID.height);
    drawFigure(figure, look, pose);
    if (pose.direction === "down-left" || pose.direction === "up-left") {
      const mirrored = new PixelGrid(0, 0, GRID.width, GRID.height);
      figure.cells.forEach((cell, index) => {
        const column = index % GRID.width;
        const row = Math.floor(index / GRID.width);
        mirrored.set(2 * GRID.footX - column, row, cell);
      });
      figure.cells = mirrored.cells;
    }
    figure.outline(C.outline);
    const ring = new PixelGrid(0, 0, GRID.width, GRID.height);
    ring.cells = figure.cells.slice();
    ring.ring(C.hover);
    sprite = { canvas: gridCanvas(figure), ring: gridCanvas(ring) };
    sprites.set(key, sprite);
  }
  return sprite;
}

export type Highlight = "none" | "hover" | "selected";

/** Draws a thread's character with its feet at `feet`, in the room's pixels. */
export function paintCharacter(
  context: CanvasRenderingContext2D,
  character: { readonly key: string },
  pose: Pose,
  feet: Point,
  highlight: Highlight = "none",
) {
  const sprite = spriteOf(lookOf(character.key), pose);
  const left = Math.round(feet.x) - GRID.footX;
  const top = Math.round(feet.y) - GRID.footY;
  if (highlight === "selected") {
    context.fillStyle = C.plateHover;
    context.fillRect(Math.round(feet.x) - 6, Math.round(feet.y) + 1, 12, 1);
  }
  context.drawImage(sprite.canvas, left, top);
  if (highlight !== "none") context.drawImage(sprite.ring, left, top);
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

/** How a character sits or walks in a state. */
export function poseOf(
  state: CharacterState,
  direction: Direction,
  walking: boolean,
  step: 0 | 1,
): Pose {
  const asleep = state === "sleeping" || state === "resting";
  return {
    direction,
    posture: walking ? "stand" : "sit",
    step: walking ? step : 0,
    gesture:
      walking || asleep
        ? "none"
        : state === "working"
          ? "typing"
          : state === "permission" || state === "question"
            ? "raising"
            : "none",
    asleep: !walking && asleep,
  };
}
