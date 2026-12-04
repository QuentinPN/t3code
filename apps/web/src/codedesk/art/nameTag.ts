// The small name tag under a character's feet: its team member's name, or its thread's title cut
// short. A tag nobody points at gives way to the bubbles and tags already over the room. Text cut
// to fit is measured once and kept, the plates' as well.
import type { Point } from "../model/geometry.ts";
import { PET_PALETTE } from "./pets-hd/palette.ts";
import { OFFICE_PALETTE as C } from "./palettes/office.ts";

const TAG_FONT = "7px ui-sans-serif, system-ui, sans-serif";
const TAG_ROOM = 36;
const TAG_HEIGHT = 9;
const TAG_PADDING = 2;
/** How far under the feet (or a seated one's hips) the tag's top is. */
const TAG_BELOW = 4;
/** A tag nobody points at lets the room show through a little. */
const FAINT_ALPHA = 0.8;
const SPEECH_ROOM = 120;
const SPEECH_PADDING = 3;

/** What already shows over the room being drawn, bubbles and tags: x, y, width, height each. */
const taken: number[] = [];

export function clearTaken() {
  taken.length = 0;
}

export function noteTaken(x: number, y: number, width: number, height: number) {
  taken.push(x, y, width, height);
}

function isTaken(x: number, y: number, width: number, height: number) {
  for (let index = 0; index < taken.length; index += 4) {
    const left = taken[index] ?? 0;
    const top = taken[index + 1] ?? 0;
    const right = left + (taken[index + 2] ?? 0);
    const bottom = top + (taken[index + 3] ?? 0);
    if (x < right && left < x + width && y < bottom && top < y + height) return true;
  }
  return false;
}

const FITTED_LIMIT = 128;
type Fitted = { readonly text: string; readonly width: number };
const fittedByFit = new Map<string, Map<string, Fitted>>();

/** A label cut to fit `room` pixels in the context's font, measured once. */
export function fitText(context: CanvasRenderingContext2D, label: string, room: number) {
  const fit = `${context.font}|${room}`;
  let fitted = fittedByFit.get(fit);
  if (fitted === undefined) {
    fitted = new Map();
    fittedByFit.set(fit, fitted);
  }
  let found = fitted.get(label);
  if (found === undefined) {
    let text = label;
    if (context.measureText(text).width > room) {
      while (text.length > 1 && context.measureText(`${text}…`).width > room) {
        text = text.slice(0, -1);
      }
      text = `${text.trimEnd()}…`;
    }
    if (fitted.size >= FITTED_LIMIT) fitted.clear();
    found = { text, width: Math.ceil(context.measureText(text).width) };
    fitted.set(label, found);
  }
  return found;
}

/**
 * A name tag centred under `feet`. One `pointed` at always shows, at full strength; another is
 * left out where it would cover a bubble or a tag already drawn.
 */
export function paintNameTag(
  context: CanvasRenderingContext2D,
  label: string,
  feet: Point,
  pointed: boolean,
) {
  if (!label) return;
  context.font = TAG_FONT;
  const { text, width } = fitText(context, label, TAG_ROOM);
  const x = Math.round(feet.x);
  const top = Math.round(feet.y) + TAG_BELOW;
  const box = width + TAG_PADDING * 2;
  const left = x - Math.ceil(box / 2);
  if (!pointed && isTaken(left, top, box, TAG_HEIGHT)) return;
  noteTaken(left, top, box, TAG_HEIGHT);
  context.globalAlpha = pointed ? 1 : FAINT_ALPHA;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = C.plate;
  context.fillRect(left, top, box, TAG_HEIGHT);
  context.fillStyle = C.plateText;
  context.fillText(text, x, top + TAG_HEIGHT / 2 + 0.5);
  context.globalAlpha = 1;
}

/** Derived from OpenSpace src/room/draw.ts (paintSpeech): words in a bubble, its tail on `at`. */
export function paintSpeech(context: CanvasRenderingContext2D, words: string, at: Point) {
  context.font = TAG_FONT;
  const { text, width } = fitText(context, words, SPEECH_ROOM);
  const x = Math.round(at.x);
  const box = width + SPEECH_PADDING * 2;
  const left = x - Math.ceil(box / 2);
  const top = Math.round(at.y) - TAG_HEIGHT - 4;
  noteTaken(left, top, box, TAG_HEIGHT + 4);
  context.fillStyle = PET_PALETTE.bubble;
  context.fillRect(left + 1, top, box - 2, TAG_HEIGHT + 1);
  context.fillRect(left, top + 1, box, TAG_HEIGHT - 1);
  context.fillRect(x - 2, top + TAG_HEIGHT + 1, 5, 1);
  context.fillRect(x - 1, top + TAG_HEIGHT + 2, 3, 1);
  context.fillRect(x, top + TAG_HEIGHT + 3, 1, 1);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = PET_PALETTE.bubbleInk;
  context.fillText(text, x, top + TAG_HEIGHT / 2 + 1);
}
