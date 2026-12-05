// Ported from OpenSpace src/room/chibi.ts (chibiPiece, chibiHead) and chibi-hd.ts (HD_PIECES), MIT, see ../../NOTICE.
import { DEFAULT_LOOK, GEAR_SLOTS, type GearSlot, type Look } from "@t3tools/contracts";

import { boundedCache } from "../../art/people-hd/cache";
import { OUTLINE, isOutline, type Art } from "../../art/people-hd/kit";
import { hdArt, type Pose } from "../../art/people-hd/sprite";
import { CLOTH_COLORS, SKIN_TONES } from "../../model/look";
import type { BodyPart } from "./lookChoices";

/** The square of the sprite each tile shows, in art pixels. */
const PARTS: Readonly<Record<BodyPart, { x: number; y: number; size: number }>> = {
  hat: { x: -2, y: -12, size: 28 },
  head: { x: 0, y: -4, size: 24 },
  chest: { x: 4, y: 17, size: 16 },
  legs: { x: 6, y: 26, size: 12 },
  feet: { x: 7, y: 27, size: 11 },
  wrist: { x: 2, y: 22, size: 8 },
  waist: { x: 8, y: 20, size: 16 },
  body: { x: -7, y: -2, size: 38 },
  back: { x: -7, y: -2, size: 38 },
};
/** The first row under the chin: below it, the face is the dummy's, not the piece's. */
const NECK_ROW = 19;
/** Tiles are drawn at about this many screen pixels, twice the size they are shown. */
const TILE_PIXELS = 128;
const MANNEQUIN = { line: "rgb(128 136 160 / 0.7)", body: "rgb(128 136 160 / 0.2)" } as const;

const NO_GEAR = Object.fromEntries(GEAR_SLOTS.map((slot) => [slot, "none"])) as {
  [Slot in GearSlot]: "none";
};
/** Nothing on but plain trousers, which stay see-through like the body unless they are the piece shown. */
const DUMMY: Partial<Look> = {
  ...NO_GEAR,
  hair: "none",
  beard: "none",
  hat: "none",
  headphones: false,
  glasses: null,
  sunglasses: false,
  watch: false,
  top: "none",
  bottom: "pants",
  shoes: "barefoot",
};
const STANDING: Pose = {
  direction: "down-right",
  posture: "stand",
  step: 0,
  gesture: "none",
  smiling: true,
  asleep: false,
  droop: 0,
  tilt: 0,
  blinking: false,
  breathing: false,
};
const FROM_BEHIND: Pose = { ...STANDING, direction: "up-right" };

const cellAt = (art: Art, x: number, y: number) => {
  const column = x - art.x0;
  const row = y - art.y0;
  return column < 0 || row < 0 || column >= art.width || row >= art.height
    ? null
    : (art.cells[row * art.width + column] ?? null);
};

function tileCanvas(size: number, scale: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size * scale;
  canvas.height = size * scale;
  return { canvas, context: canvas.getContext("2d") };
}

/** A few hundred small PNGs: every tab's tiles for a handful of looks. */
const tiles = boundedCache<string, string>(600);

/** The colours a piece is drawn in, besides the skin. */
const COLOURS_OF: Partial<Record<keyof Look, readonly (keyof Look)[]>> = {
  hair: ["hairColor"],
  beard: ["beardColor"],
  hat: ["hatColor"],
  top: ["topColor", "accentColor"],
  bottom: ["bottomColor"],
  shoes: ["shoesColor"],
  ...Object.fromEntries(GEAR_SLOTS.map((slot) => [slot, ["backColor", "accentColor"]])),
};
/** The parts whose tile shows the face, its eyes and brows. */
const SHOWS_FACE: ReadonlySet<BodyPart> = new Set(["hat", "head", "body", "back"]);

/**
 * What a tile draws: the piece on the dummy, keeping only the traits of `look` that show on it,
 * so a change to another part of the look keeps the tile cached.
 */
function tileLook(look: Look, piece: Partial<Look>, part: BodyPart): Look {
  const kept: (keyof Look)[] = [
    "skin",
    ...(SHOWS_FACE.has(part) ? (["eyes", "hairColor"] as const) : []),
    ...Object.keys(piece).flatMap((trait) => COLOURS_OF[trait as keyof Look] ?? []),
  ];
  const traits = Object.fromEntries(kept.map((trait) => [trait, look[trait]])) as Partial<Look>;
  return { ...DEFAULT_LOOK, ...DUMMY, ...traits, ...piece };
}

/**
 * One piece (`piece`, in the colours of `look`) worn by a see-through dummy, cut to the part of
 * the body it is worn on, as a data URL. The body and the trousers are told apart by painting the
 * dummy again in other colours: what changes is theirs, drawn faint with a dotted outline.
 */
export function pieceTile(look: Look, piece: Partial<Look>, part: BodyPart): string {
  const dressed = tileLook(look, piece, part);
  const key = `${part}|${JSON.stringify(dressed)}`;
  const found = tiles.get(key);
  if (found !== undefined) return found;

  const pose = part === "back" ? FROM_BEHIND : STANDING;
  const shown = hdArt(dressed, pose);
  const reskinned = hdArt(
    { ...dressed, skin: dressed.skin === SKIN_TONES[0] ? SKIN_TONES[4] : SKIN_TONES[0] },
    pose,
  );
  const trousers =
    "bottom" in piece
      ? null
      : hdArt(
          {
            ...dressed,
            bottomColor:
              dressed.bottomColor === CLOTH_COLORS[0] ? CLOTH_COLORS[3] : CLOTH_COLORS[0],
          },
          pose,
        );
  const belowNeck = part !== "hat" && part !== "head" && part !== "body" && part !== "back";
  type Kind = "empty" | "dummy" | "line" | "piece";
  const kindAt = (x: number, y: number): Kind => {
    const cell = cellAt(shown, x, y);
    if (!cell) return "empty";
    if (belowNeck && y < NECK_ROW) return "dummy";
    // the line round bare skin takes its colour: it is told by what it is, not by what changes
    if (isOutline(cell)) return "line";
    if (cellAt(reskinned, x, y) !== cell || (trousers && cellAt(trousers, x, y) !== cell)) {
      return "dummy";
    }
    return "piece";
  };

  const { x: left, y: top, size } = PARTS[part];
  const scale = Math.round(TILE_PIXELS / size);
  const { canvas, context } = tileCanvas(size, scale);
  if (!context) return "";
  for (let y = top; y < top + size; y++) {
    for (let x = left; x < left + size; x++) {
      const kind = kindAt(x, y);
      const nextToPiece = [kindAt(x - 1, y), kindAt(x + 1, y), kindAt(x, y - 1), kindAt(x, y + 1)];
      if (kind === "piece" || (kind === "line" && nextToPiece.includes("piece"))) {
        context.fillStyle = cellAt(shown, x, y) ?? OUTLINE;
      } else if (kind === "line") {
        if ((x + y) % 2 !== 0) continue;
        context.fillStyle = MANNEQUIN.line;
      } else if (kind === "dummy") {
        context.fillStyle = MANNEQUIN.body;
      } else continue;
      context.fillRect((x - left) * scale, (y - top) * scale, scale, scale);
    }
  }
  const url = canvas.toDataURL();
  tiles.set(key, url);
  return url;
}

/** The face of a look and its hair, as a data URL: the team's avatars. */
export function headTile(look: Look): string {
  const key = `face|${JSON.stringify(look)}`;
  const found = tiles.get(key);
  if (found !== undefined) return found;
  const art = hdArt(look, STANDING);
  const { x: left, y: top, size } = PARTS.head;
  const scale = 2;
  const { canvas, context } = tileCanvas(size, scale);
  if (!context) return "";
  for (let y = top; y < top + size; y++) {
    for (let x = left; x < left + size; x++) {
      const cell = cellAt(art, x, y);
      if (!cell) continue;
      context.fillStyle = cell;
      context.fillRect((x - left) * scale, (y - top) * scale, scale, scale);
    }
  }
  const url = canvas.toDataURL();
  tiles.set(key, url);
  return url;
}
