// Ported from OpenSpace src/room/chibi-hd.ts (MIT, see ../../NOTICE): about 24 x 36 art pixels,
// one room pixel each, seen from the front (down-right) or behind (up-right), mirrored to face left.
// Each frame is painted once on a grid (pure, tested without a DOM), laid on a canvas when first
// drawn, and kept in a bounded cache.
import type { Look } from "@t3tools/contracts";

import type { Direction, Point } from "../../model/geometry.ts";
import type { Tilt } from "../../model/sleep.ts";
import { PixelGrid, gridCanvas } from "../pixels.ts";
import { paintFeet, paintLegs, paintRaisedArm, paintSippingArm, paintTop } from "./body.ts";
import { boundedCache } from "./cache.ts";
import { HEAD, paintBeard, paintEar, paintFaceSkin, paintFeatures, paintGlasses } from "./face.ts";
import {
  paintGear,
  paintGearBehind,
  paintGlow,
  paintHelmetGlass,
  paintShoulderGear,
} from "./gear.ts";
import {
  paintFringe,
  paintHairBehind,
  paintHairCap,
  paintHairOver,
  paintHairOverBack,
  showsEar,
  type HairPaint,
} from "./hair.ts";
import {
  coversHead,
  paintEyeGear,
  paintFaceGear,
  paintHat,
  paintHeadphones,
  paintSmoke,
} from "./headwear.ts";
import {
  ANCHOR,
  BOX,
  HEAD_LIFT,
  ball,
  hdTones,
  layer,
  newArt,
  outfitOf,
  type Arm,
  type Art,
  type Body,
  type Frame,
  type Gesture,
  type Leg,
  type Posture,
} from "./kit.ts";

export { ANCHOR };
export type { Posture };

export interface Pose {
  readonly direction: Direction;
  readonly posture: Posture;
  /** Which foot is forward while walking, which hand is up while typing. */
  readonly step: 0 | 1;
  readonly gesture: Gesture;
  readonly smiling: boolean;
  /** The eyes shut. */
  readonly asleep: boolean;
  /** Seated, the rows the head hangs forward. */
  readonly droop: number;
  /** Seated, slumped asleep: the shoulder the head lies on (as drawn facing right); 0 upright. */
  readonly tilt: Tilt;
  /** The eyes shut for an instant. */
  readonly blinking: boolean;
  /** The out-breath: the head dips a pixel. */
  readonly breathing: boolean;
}

/** Slumped, the body sinks a row and the head SLUMP_DROP more, leaning SLUMP_LEAN columns a row above the neck. */
const SLUMP_DROP = 2;
const SLUMP_LEAN = 0.2;
const NECK_ROW = 20 - HEAD_LIFT;

/** How far a slumped head leans at `row`, towards its shoulder. */
export const leanAt = (tilt: Tilt, row: number) => tilt * Math.round((NECK_ROW - row) * SLUMP_LEAN);

/** Draws on a layer of its own, leant over towards a shoulder about the neck, then lays it on `art`. */
function leaning(art: Art, tilt: Tilt, draw: (part: Art) => void) {
  if (tilt === 0) {
    draw(art);
    return;
  }
  const part = newArt();
  part.dx = art.dx;
  part.dy = art.dy;
  draw(part);
  part.cells.forEach((cell, index) => {
    if (!cell) return;
    const row = Math.floor(index / part.width);
    const column = (index % part.width) + leanAt(tilt, row + part.y0 - art.dy - HEAD_LIFT);
    if (column >= 0 && column < art.width) art.cells[row * art.width + column] = cell;
  });
}

/** The legs of a frame: standing, a step (one leg lifted and forward), or the shins under the lap, seated from the front. */
function legsOf(frame: Frame): Leg[] {
  if (frame.posture === "sit") {
    return frame.back
      ? []
      : [
          { x: 10, last: 31, shoeX: 10, shoeY: 32, side: 0 },
          { x: 15, last: 31, shoeX: 15, shoeY: 32, side: 1 },
        ];
  }
  let near: Leg = { x: 8, last: 32, shoeX: 8, shoeY: 33, side: 0 };
  let far: Leg = { x: 13, last: 32, shoeX: 13, shoeY: 33, side: 1 };
  if (frame.posture === "walk" && frame.step === 0) {
    far = { x: 14, last: 31, shoeX: 14, shoeY: 32, side: 1 };
  }
  if (frame.posture === "walk" && frame.step === 1) {
    near = { x: 7, last: 31, shoeX: 7, shoeY: 32, side: 0 };
  }
  return [near, far];
}

/** The arms of a frame: hanging and swinging, or bent forward to the keys (the hands taking turns while typing). */
function armsOf(frame: Frame): Arm[] {
  const typing = frame.gesture === "typing";
  const lifted = (side: 0 | 1) => (typing && frame.step === side ? -1 : 0);
  if (frame.posture === "sit" && !frame.back) {
    return [
      {
        x: 5,
        from: 21,
        to: 24,
        hand: { x: 11, y: 25 + lifted(0) },
        side: 0,
        forearm: { x: 5, y: 25, width: 6 },
      },
      {
        x: 17,
        from: 21,
        to: 23,
        hand: { x: 20, y: 24 + lifted(1) },
        side: 1,
        forearm: { x: 17, y: 24, width: 3 },
      },
    ];
  }
  if (frame.posture === "sit") {
    return [
      { x: 5, from: 21, to: 23, hand: { x: 4, y: 24 + lifted(0) }, side: 0 },
      { x: 17, from: 21, to: 23, hand: { x: 18, y: 24 + lifted(1) }, side: 1 },
    ];
  }
  const swing = frame.posture === "walk" ? frame.step : -1;
  return [
    {
      x: 5,
      from: 21,
      to: swing === 0 ? 25 : 26,
      hand: { x: 5, y: swing === 0 ? 26 : 27 },
      side: 0,
    },
    {
      x: 17,
      from: 21,
      to: swing === 1 ? 25 : 26,
      hand: { x: 17, y: swing === 1 ? 26 : 27 },
      side: 1,
    },
  ];
}

/** The first row with something drawn on it, between two columns (all of them by default). */
function topRow(art: Art, from: number = BOX.x0, to: number = BOX.x0 + BOX.width - 1): number {
  for (let row = 0; row < BOX.height; row++) {
    for (let x = from; x <= to; x++)
      if (art.cells[row * BOX.width + x - BOX.x0]) return row + BOX.y0;
  }
  return ANCHOR.stand;
}

/** The highest row of the head under its hair, and with what stands up from it (a bun, spikes), from the front. */
const tops = new Map<string, number>();
function headTop(look: Look, hatted: boolean): number {
  const key = `${look.hair}|${hatted}`;
  let top = tops.get(key);
  if (top === undefined) {
    const art = newArt();
    const h: HairPaint = {
      art,
      look,
      hair: hdTones(look.hairColor),
      skin: hdTones(look.skin),
      front: true,
      hatted,
    };
    ball(art, HEAD.cx, HEAD.cy, HEAD.rx, HEAD.ry, h.skin);
    paintHairCap(h);
    paintHairOver(h);
    top = topRow(art, 4, 20);
    tops.set(key, top);
  }
  return top;
}

/** What is drawn on `art` drawn again across the body's middle: the other arm. */
function mirrorAcross(art: Art) {
  for (let row = 0; row < art.height; row++) {
    for (let column = 0; column < art.width / 2; column++) {
      const at = row * art.width + column;
      const opposite = row * art.width + art.width - 1 - column;
      art.cells[at] ??= art.cells[opposite] ?? null;
      art.cells[opposite] ??= art.cells[at] ?? null;
    }
  }
}

/** The head: the neck, the head ball, the hair, the face and its features (from the front), what is worn on it. */
function paintHead(art: Art, b: Body) {
  const { skin, look } = b;
  const hat = b.outfit.hat;
  const hatted = coversHead(hat);
  const h: HairPaint = { art, look, hair: b.hair, skin, front: b.front, hatted };
  if (!b.frame.droop && !b.frame.tilt && !b.frame.breath) art.rect(10, 18, 4, 3, skin.shade);
  ball(art, HEAD.cx, HEAD.cy, HEAD.rx, HEAD.ry, skin);
  paintHairCap(h);
  if (b.front) {
    paintFaceSkin(art, skin);
    paintFeatures(b);
    paintBeard(b);
    paintFringe(h);
    paintHairOver(h);
    if (showsEar(look, true)) paintEar(art, skin, true);
  } else {
    paintHairOver(h);
    if (showsEar(look, false)) paintEar(art, skin, false);
    paintBeard(b);
  }
  paintFaceGear(art, b);
  paintEyeGear(art, b);
  paintGlasses(b, b.outfit.sunglasses === true);
  if (b.outfit.headphones) layer(art, (part) => paintHeadphones(part, b, headTop(look, false)));
  if (hat) layer(art, (part) => paintHat(part, b, hat, b.outfit.hatColor, headTop(look, hatted)));
}

/** A frame of a look, facing right (down-right, or up-right from behind), on its grid. */
function paint(look: Look, frame: Frame): Art {
  const art = newArt();
  const front = !frame.back;
  const outfit = outfitOf(look);
  const stretching = frame.gesture === "stretching";
  const b: Body = {
    art,
    look,
    worn: look,
    outfit,
    front,
    sit: frame.posture === "sit",
    walk: frame.posture === "walk",
    step: frame.step,
    frame,
    bob: frame.posture === "walk" && frame.step === 1 ? -1 : 0,
    skin: hdTones(look.skin),
    hair: hdTones(look.hairColor),
    legs: legsOf(frame),
    arms: stretching ? [] : armsOf(frame),
    raising: frame.gesture === "raising" || frame.gesture === "sipping" || stretching,
    typing: frame.gesture === "typing" && frame.posture === "sit",
  };
  const h: HairPaint = {
    art,
    look,
    hair: b.hair,
    skin: b.skin,
    front,
    hatted: coversHead(outfit.hat),
  };
  const sunk = frame.tilt === 0 ? 0 : 1;
  art.dy = b.bob + headDrop(frame);
  if (outfit.hat === "spaceHelmet") paintHelmetGlass(art);
  art.dy = b.bob + sunk;
  paintGearBehind(art, b);
  art.dy = b.bob + headDrop(frame);
  leaning(art, frame.tilt, (part) => paintHairBehind({ ...h, art: part }));
  art.dy = 0;
  if (look.top !== "blanket") {
    paintLegs(b);
    paintFeet(b);
  }
  art.dy = b.bob + sunk;
  paintTop(b);
  art.dy = b.bob + sunk - HEAD_LIFT;
  if (!front) paintHairOverBack(h);
  art.dy = b.bob + sunk;
  paintGear(art, b);
  art.dy = b.bob + headDrop(frame);
  leaning(art, frame.tilt, (part) => paintHead(part, { ...b, art: part }));
  art.dy = b.bob + sunk;
  paintShoulderGear(art, b);
  art.dy = b.bob;
  if (frame.gesture === "raising") layer(art, (part) => paintRaisedArm(part, b));
  if (frame.gesture === "sipping") layer(art, (part) => paintSippingArm(part, b));
  if (stretching) {
    layer(art, (part) => {
      paintRaisedArm(part, b);
      mirrorAcross(part);
    });
  }
  art.dy = 0;
  art.contour();
  art.dy = b.bob - HEAD_LIFT;
  paintSmoke(art, b);
  art.dy = b.bob;
  paintGlow(art, b);
  art.dy = 0;
  return art;
}

/** How many rows the head hangs below its place. */
function hang(frame: Frame): number {
  if (frame.tilt !== 0) return 1 + SLUMP_DROP;
  return frame.droop || (frame.breath ? 1 : 0);
}

/** How many rows below its own the head is drawn. */
const headDrop = (frame: Frame) => hang(frame) - HEAD_LIFT;

/** A column right of the sprite's middle, as the pose faces: mirrored facing left. */
const facing = (pose: Pose, x: number) => (pose.direction.endsWith("left") ? -x : x);

/** How far a pose's head top is from its place, in room pixels: what is drawn over it follows it. */
export function headOffsetOf(pose: Pose): Point {
  const frame = frameOf(pose);
  return { x: facing(pose, leanAt(frame.tilt, HEAD.cy - HEAD.ry - HEAD_LIFT)), y: hang(frame) };
}

/**
 * Where a pose's nose is from its anchor, in room pixels; from behind, the side of the head it
 * leans to, where the face peeks out.
 */
export function noseOf(pose: Pose): Point {
  const frame = frameOf(pose);
  const row = (frame.back ? 13 : 15) - HEAD_LIFT;
  const column = frame.back ? ANCHOR.x + (frame.tilt || 1) * 10 : 14;
  return {
    x: facing(pose, column + leanAt(frame.tilt, row) - ANCHOR.x),
    y: row + hang(frame) - anchorRow(pose),
  };
}

/** The frame a pose needs: what does not show is left out, so the same picture is kept once. */
function frameOf(pose: Pose): Frame {
  const back = pose.direction.startsWith("up");
  const sit = pose.posture === "sit";
  const typing = pose.gesture === "typing" && sit;
  const moving = pose.posture === "walk" || typing;
  const tilt = sit ? pose.tilt : 0;
  const droop = sit && tilt === 0 ? pose.droop : 0;
  return {
    back,
    posture: pose.posture,
    step: moving ? pose.step : 0,
    blinking: !back && (pose.asleep || pose.blinking),
    smiling: !back && !pose.asleep && pose.smiling,
    droop,
    tilt,
    breath: sit && droop === 0 && tilt === 0 && pose.breathing,
    gesture:
      (pose.gesture === "typing" && !typing) || (pose.gesture === "sipping" && !sit)
        ? "none"
        : pose.gesture,
  };
}

const lookKeys = new WeakMap<Look, string>();
/** A look's traits in a fixed order, whatever order its fields came in; worked out once per look object. */
function lookKey(look: Look): string {
  let key = lookKeys.get(look);
  if (key === undefined) {
    key = JSON.stringify(
      Object.keys(look)
        .toSorted()
        .map((field) => [field, look[field as keyof Look]]),
    );
    lookKeys.set(look, key);
  }
  return key;
}

const frameKey = (frame: Frame) =>
  `${frame.back}|${frame.posture}|${frame.step}|${frame.blinking}|${frame.smiling}|${frame.droop}|${frame.tilt}|${frame.breath}|${frame.gesture}`;

/** A look in a pose on its grid, facing right. Pure. */
export const hdArt = (look: Look, pose: Pose): Art => paint(look, frameOf(pose));

/** Where a pose's anchor is: under the soles standing, under the hips seated. */
const anchorRow = (pose: Pose) => (pose.posture === "sit" ? ANCHOR.sit : ANCHOR.stand);

interface Kept {
  readonly art: Art;
  readonly top: number;
  /** Facing right, then left; the outline of the pointer's ring the same. */
  readonly canvases: [HTMLCanvasElement | null, HTMLCanvasElement | null];
  readonly rings: [HTMLCanvasElement | null, HTMLCanvasElement | null];
}

/**
 * Each entry is a few 40 x 56 canvases. A seated person cycles through about four frames (blink x
 * breath), up to some sixteen with its rare gestures and a walk: room for ~30 people's every frame.
 */
const SPRITE_LIMIT = 512;
const kept = boundedCache<string, Kept>(SPRITE_LIMIT);

function keptFor(look: Look, pose: Pose): Kept {
  const frame = frameOf(pose);
  const key = `${lookKey(look)}|${frameKey(frame)}`;
  let found = kept.get(key);
  if (!found) {
    const art = paint(look, frame);
    found = { art, top: topRow(art), canvases: [null, null], rings: [null, null] };
    kept.set(key, found);
  }
  return found;
}

/** How far above the anchor the top of the person (hat included) is, in room pixels. */
export const hdHeight = (look: Look, pose: Pose) => anchorRow(pose) - keptFor(look, pose).top;

/**
 * Draws a look in a pose with its anchor (feet standing, hips seated) at (x, y), in room pixels;
 * `ring`, when given, is the colour of the outline round them (under the pointer).
 */
export function drawHd(
  context: CanvasRenderingContext2D,
  look: Look,
  pose: Pose,
  x: number,
  y: number,
  ring: string | null,
) {
  const found = keptFor(look, pose);
  const side = pose.direction.endsWith("left") ? 1 : 0;
  const mirrored = side === 1;
  const canvas = (found.canvases[side] ??= gridCanvas(found.art, mirrored));
  const left = Math.round(x) - (ANCHOR.x - BOX.x0);
  const top = Math.round(y) - (anchorRow(pose) - BOX.y0);
  context.drawImage(canvas, left, top);
  if (ring === null) return;
  const outline = (found.rings[side] ??= ringCanvas(found.art, ring, mirrored));
  context.drawImage(outline, left, top);
}

function ringCanvas(art: Art, colour: string, mirrored: boolean) {
  const ring = new PixelGrid(art.x0, art.y0, art.width, art.height);
  ring.cells = art.cells.slice();
  ring.ring(colour);
  return gridCanvas(ring, mirrored);
}
