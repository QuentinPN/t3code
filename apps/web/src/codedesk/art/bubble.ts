// The thought bubbles over a head: a sleeper's comes and goes with its "zZ", a question's pops in
// once with its "?" and stays still. Every frame is a small cached sprite, its tail tip at the
// bottom middle.
import { hashOf } from "../model/hash.ts";
import { OUTLINE, WARDROBE_COLORS } from "./people-hd/palette.ts";
import { PixelGrid, gridCanvas } from "./pixels.ts";

export type Bubble =
  | "tiny"
  | "small"
  | "medium"
  | "full"
  | "z-faint"
  | "z"
  | "zz-faint"
  | "zz"
  | "question";

const BUBBLE_SIZE = { width: 13, height: 13 } as const;
const QUESTION_INK = "#5b8def";

const SLEEP_BEAT_MS = 150;
const SLEEP_CYCLE: readonly (Bubble | null)[] = [
  "tiny",
  "small",
  "medium",
  "full",
  "z-faint",
  "z",
  "z",
  "zz-faint",
  "zz",
  "zz",
  "zz",
  "zz",
  "zz-faint",
  "z",
  "z-faint",
  "full",
  "medium",
  "small",
  "tiny",
  null,
];
export const SLEEP_CYCLE_MS = SLEEP_BEAT_MS * SLEEP_CYCLE.length;

const POP_BEAT_MS = 90;
const POP: readonly Bubble[] = ["small", "medium"];

/** A sleeper's bubble at `time`, each sleeper at its own point of the cycle. */
export function sleepBubbleAt(key: string, time: number, reducedMotion: boolean): Bubble | null {
  if (reducedMotion) return "zz";
  const into = (time + (hashOf(key) % SLEEP_CYCLE_MS)) % SLEEP_CYCLE_MS;
  return SLEEP_CYCLE[Math.floor(into / SLEEP_BEAT_MS)] ?? null;
}

/** A question's bubble `time` after it started at `since`: a pop, then still. */
export function questionBubbleAt(since: number, time: number, reducedMotion: boolean): Bubble {
  const beat = Math.floor((time - since) / POP_BEAT_MS);
  return reducedMotion || beat < 0 ? "question" : (POP[beat] ?? "question");
}

/* The art: the body's fill, outlined after, its lower left edge shaded. */

const BODIES: Readonly<Record<"tiny" | "small" | "medium" | "full", readonly string[]>> = {
  tiny: [".....###", ".....###", "......#"],
  small: [".....###", "....#####", "....#####", "....#####", ".....###", "......#"],
  medium: [
    ".....###",
    "...#######",
    "..#########",
    "..#########",
    "..#########",
    "...#######",
    "....#####",
    ".....###",
    "......#",
  ],
  full: [
    "....#####",
    "..#########",
    ".###########",
    ".###########",
    ".###########",
    ".###########",
    ".###########",
    "..#########",
    "...#######",
    ".....###",
    "......#",
  ],
};

const SMALL_Z = ["xxx", "..x", ".x.", "xxx"];
const BIG_Z = ["xxxx", "...x", "..x.", ".x..", "xxxx"];
const QUESTION = [".xxx.", "xx.xx", "...xx", "..xx.", "..x..", ".....", "..x.."];

const FILL = WARDROBE_COLORS.white;
const SHADE = WARDROBE_COLORS.whiteShade;
const FAINT = WARDROBE_COLORS.steelDark;

/** What a full bubble holds: [rows, x, y, colour] each. */
const CONTENT: Readonly<
  Record<Bubble, ReadonlyArray<readonly [readonly string[], number, number, string]>>
> = {
  tiny: [],
  small: [],
  medium: [],
  full: [],
  "z-faint": [[BIG_Z, 6, 4, FAINT]],
  z: [[BIG_Z, 6, 4, OUTLINE]],
  "zz-faint": [
    [BIG_Z, 6, 4, OUTLINE],
    [SMALL_Z, 2, 3, FAINT],
  ],
  zz: [
    [BIG_Z, 6, 4, OUTLINE],
    [SMALL_Z, 2, 3, OUTLINE],
  ],
  question: [[QUESTION, 4, 2, QUESTION_INK]],
};

const bodyOf = (bubble: Bubble) =>
  bubble === "tiny" || bubble === "small" || bubble === "medium" ? BODIES[bubble] : BODIES.full;

/** A bubble's pixels on a grid of BUBBLE_SIZE, outline included. */
function bubbleGrid(bubble: Bubble): PixelGrid {
  const { width, height } = BUBBLE_SIZE;
  const grid = new PixelGrid(0, 0, width, height);
  const body = bodyOf(bubble);
  const top = height - 1 - body.length;
  grid.pattern(0, top, body, { "#": FILL });
  for (let y = top + Math.floor(body.length / 2); y < height; y++) {
    for (let x = 0; x < Math.floor(width / 2); x++) {
      const edge = grid.get(x - 1, y) === null || grid.get(x, y + 1) === null;
      if (grid.get(x, y) === FILL && edge) grid.set(x, y, SHADE);
    }
  }
  for (const [rows, x, y, colour] of CONTENT[bubble]) grid.pattern(x, y, rows, { x: colour });
  return grid.outline(OUTLINE);
}

const sprites = new Map<Bubble, HTMLCanvasElement>();

export function bubbleCanvas(bubble: Bubble): HTMLCanvasElement {
  let canvas = sprites.get(bubble);
  if (!canvas) {
    canvas = gridCanvas(bubbleGrid(bubble));
    sprites.set(bubble, canvas);
  }
  return canvas;
}
