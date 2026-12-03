// The thought bubbles over a head: a sleeper's comes and goes with its "zZ", a question's "?", a
// permission's "!", a finished thread's tick or a failed one's cross pops in once and stays still;
// a worker's dots take turns as it types, a visitor's chat comes and goes. Every frame is a small
// cached sprite, its tail tip at the bottom middle. And the snot bubble at a deep sleeper's nose.
import { hashOf } from "../model/hash.ts";
import { OUTLINE, WARDROBE_COLORS } from "./people-hd/palette.ts";
import { PixelGrid, channelsOf, gridCanvas } from "./pixels.ts";

export type Bubble =
  | "tiny"
  | "small"
  | "medium"
  | "z-faint"
  | "z"
  | "zz-faint"
  | "zz"
  | "question"
  | "exclaim"
  | "check"
  | "cross"
  | "typing-0"
  | "typing-1"
  | "typing-2"
  | "chat";

/** The bubbles that pop in once and stay. */
export type Callout = "question" | "exclaim" | "check" | "cross";

const BUBBLE_SIZE = { width: 13, height: 13 } as const;
const CALLOUT_INK: Readonly<Record<Callout, string>> = {
  question: "#5b8def",
  exclaim: "#f5b84a",
  check: "#3dbb8c",
  cross: "#ef4f6a",
};
const TYPING_INK = "#5b8def";

const SLEEP_BEAT_MS = 150;
// Never an empty full-size bubble: once grown past a puff it already holds its "z".
const SLEEP_CYCLE: readonly (Bubble | null)[] = [
  "tiny",
  "small",
  "z-faint",
  "z-faint",
  "z",
  "z",
  "z",
  "zz-faint",
  "zz",
  "zz",
  "zz",
  "zz",
  "zz-faint",
  "z",
  "z",
  "z-faint",
  "z-faint",
  "small",
  "tiny",
  null,
];
export const SLEEP_CYCLE_MS = SLEEP_BEAT_MS * SLEEP_CYCLE.length;

const POP_BEAT_MS = 90;
const POP: readonly Bubble[] = ["small", "medium"];

const TYPING_BEAT_MS = 260;
const TYPING: readonly Bubble[] = ["typing-0", "typing-1", "typing-2"];
const TYPING_CYCLE_MS = TYPING_BEAT_MS * TYPING.length;

/** A visitor's chat: CHAT_MS shown in each CHAT_CYCLE_MS. */
const CHAT_MS = 1800;
const CHAT_CYCLE_MS = 4400;

/** A worker's dots at `time`, each worker on its own beat; the middle one held under reduced motion. */
export function typingBubbleAt(key: string, time: number, reducedMotion: boolean): Bubble {
  if (reducedMotion) return "typing-1";
  const into = (time + (hashOf(key) % TYPING_CYCLE_MS)) % TYPING_CYCLE_MS;
  return TYPING[Math.floor(into / TYPING_BEAT_MS)] ?? "typing-0";
}

/** A visitor's chat bubble at `time`, now and then, each on its own beat; held under reduced motion. */
export function chatBubbleAt(key: string, time: number, reducedMotion: boolean): Bubble | null {
  if (reducedMotion) return "chat";
  return (time + (hashOf(key) % CHAT_CYCLE_MS)) % CHAT_CYCLE_MS < CHAT_MS ? "chat" : null;
}

/** A sleeper's bubble at `time`, each sleeper at its own point of the cycle. */
export function sleepBubbleAt(key: string, time: number, reducedMotion: boolean): Bubble | null {
  if (reducedMotion) return "zz";
  const into = (time + (hashOf(key) % SLEEP_CYCLE_MS)) % SLEEP_CYCLE_MS;
  return SLEEP_CYCLE[Math.floor(into / SLEEP_BEAT_MS)] ?? null;
}

/** A callout's bubble `time` after it started at `since`: a pop, then still. */
export function calloutBubbleAt(
  callout: Callout,
  since: number,
  time: number,
  reducedMotion: boolean,
): Bubble {
  const beat = Math.floor((time - since) / POP_BEAT_MS);
  return reducedMotion || beat < 0 ? callout : (POP[beat] ?? callout);
}

/* The art: the body's fill, outlined after, its lower left edge shaded. */

type BodyShape = "tiny" | "small" | "medium" | "full" | "pill";

const BODIES: Readonly<Record<BodyShape, readonly string[]>> = {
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
  pill: [
    "..#########",
    ".###########",
    ".###########",
    ".###########",
    "..#########",
    ".....###",
    "......#",
  ],
};

const SMALL_Z = ["xxx", "..x", ".x.", "xxx"];
const BIG_Z = ["xxxx", "...x", "..x.", ".x..", "xxxx"];
const QUESTION = [".xxx.", "xx.xx", "...xx", "..xx.", "..x..", ".....", "..x.."];
const EXCLAIM = ["xxx", "xxx", "xxx", ".x.", ".x.", "...", ".x."];
const CHECK = [".....x", "....xx", "x..xx.", "xxxx..", ".xx..."];
const CROSS = ["x...x", "xx.xx", ".xxx.", "xx.xx", "x...x"];
const DOT = ["x"];
/** The top row of a pill's inside. */
const PILL_TOP = BUBBLE_SIZE.height - 1 - BODIES.pill.length + 1;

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
  question: [[QUESTION, 4, 2, CALLOUT_INK.question]],
  exclaim: [[EXCLAIM, 5, 2, CALLOUT_INK.exclaim]],
  check: [[CHECK, 3, 3, CALLOUT_INK.check]],
  cross: [[CROSS, 4, 3, CALLOUT_INK.cross]],
  "typing-0": typingDots(0),
  "typing-1": typingDots(1),
  "typing-2": typingDots(2),
  chat: [
    [["xxx.xxx"], 3, PILL_TOP, FAINT],
    [["xx.xx"], 3, PILL_TOP + 2, FAINT],
  ],
};

/** Three dots in a pill, the `lifted` one a row up and lit. */
function typingDots(lifted: number) {
  return [0, 1, 2].map(
    (dot) =>
      [
        DOT,
        3 + dot * 3,
        PILL_TOP + (dot === lifted ? 1 : 2),
        dot === lifted ? TYPING_INK : FAINT,
      ] as const,
  );
}

function bodyOf(bubble: Bubble): readonly string[] {
  if (bubble === "tiny" || bubble === "small" || bubble === "medium") return BODIES[bubble];
  return bubble === "chat" || bubble.startsWith("typing") ? BODIES.pill : BODIES.full;
}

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

/* The snot bubble: see-through, a glint at its top left; a few drops the instant it bursts. */

export type Snot = 1 | 2 | 3 | 4 | "burst";

const SNOT_RIM = WARDROBE_COLORS.tear;
const SNOT_FILL = `rgb(${channelsOf(WARDROBE_COLORS.lens).join(" ")} / 0.55)`;
/** Its box, as wide as the biggest: each bubble sits on its bottom middle. */
const SNOT_BOX = 5;

const SNOTS: Readonly<Record<Snot, readonly string[]>> = {
  1: ["gr", "rf"],
  2: [".r.", "rgr", ".r."],
  3: [".rr.", "rgfr", "rffr", ".rr."],
  4: [".rrr.", "rgffr", "rfffr", "rfffr", ".rrr."],
  burst: ["r...r", ".....", "r...r", ".....", "..r.."],
};

function snotGrid(snot: Snot): PixelGrid {
  const grid = new PixelGrid(0, 0, SNOT_BOX, SNOT_BOX);
  const rows = SNOTS[snot];
  const width = rows[0]?.length ?? 0;
  grid.pattern(Math.floor((SNOT_BOX - width) / 2), SNOT_BOX - rows.length, rows, {
    r: SNOT_RIM,
    f: SNOT_FILL,
    g: WARDROBE_COLORS.lensShine,
  });
  return grid;
}

const snots = new Map<Snot, HTMLCanvasElement>();

/** A snot bubble's sprite, SNOT_BOX square, the bubble on its bottom middle. */
export function snotCanvas(snot: Snot): HTMLCanvasElement {
  let canvas = snots.get(snot);
  if (!canvas) {
    canvas = gridCanvas(snotGrid(snot));
    snots.set(snot, canvas);
  }
  return canvas;
}
