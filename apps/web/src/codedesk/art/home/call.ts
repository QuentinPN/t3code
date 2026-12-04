// Derived from OpenSpace src/room/cozy/home/kit.ts (paintCall), index.ts (callFace) and rooms.ts
// (callers) (MIT, see ../../NOTICE): the team in a video call on the user's screen at home, a tile
// each, their faces cut from their HD sprites.
import type { Look } from "@t3tools/contracts";

import { strangerLook } from "../../model/look.ts";
import type { Room } from "../../model/office.ts";
import { boundedCache } from "../people-hd/cache.ts";
import { isOutline } from "../people-hd/kit.ts";
import { hdArt, type Pose } from "../people-hd/sprite.ts";
import { HOME_PALETTE as H } from "../palettes/home.ts";
import { onLeftFace, type Cell, type PixelTarget } from "../pixels.ts";
import type { CallSpot } from "./kit.ts";

/** Who shows in the call: the first `speaking` of them are at work and take turns speaking. */
export interface Call {
  readonly looks: readonly Look[];
  readonly speaking: number;
}

/** As many faces as the largest call has tiles. */
const CALL_LIMIT = 4;

/** The threads at the desks of every room, those at work first: who is in the call. */
export function callOf(rooms: readonly Room[], limit = CALL_LIMIT): Call {
  const seated = rooms.flatMap((room) => (room.kind === "project" ? room.characters : []));
  const working = seated.filter(({ state }) => state === "working");
  const others = seated.filter(({ state }) => state !== "working");
  return {
    looks: [...working, ...others].slice(0, limit).map(({ look }) => look),
    speaking: Math.min(working.length, limit),
  };
}

const STAND_INS = Array.from({ length: CALL_LIMIT }, (_, index) =>
  strangerLook(`call-stand-in-${index}`),
);
/** Nobody at work yet: strangers take their turns speaking. */
const NOBODY: Call = { looks: STAND_INS, speaking: STAND_INS.length };

const FACING: Pose = {
  direction: "down-right",
  posture: "sit",
  step: 0,
  gesture: "none",
  smiling: true,
  asleep: false,
  droop: 0,
  tilt: 0,
  blinking: false,
  breathing: false,
};

/** In the sprite's pixels: the head and shoulders' columns, the shoulders' last row, eyes, mouth. */
const CROP = { left: 0, right: 25, bottom: 23 } as const;
const EYES = [10.5, 16.5] as const;
const EYE_ROW = 11;
const MOUTH = { x: 13.5, y: 15.5 } as const;

interface Head {
  readonly cells: readonly Cell[];
  readonly mouth: number;
}

const lookKeys = new WeakMap<Look, string>();
const keyOf = (look: Look) => {
  let key = lookKeys.get(look);
  if (key === undefined) {
    key = JSON.stringify(look);
    lookKeys.set(look, key);
  }
  return key;
};

/** Each cell of a block takes the colour most of it shows (the outline only where nothing else). */
function modeOf(colours: readonly Cell[]): Cell {
  const counts = new Map<string, number>();
  let empty = 0;
  for (const colour of colours) {
    if (colour === null) empty++;
    else counts.set(colour, (counts.get(colour) ?? 0) + (isOutline(colour) ? 0.4 : 1));
  }
  if (empty * 2 > colours.length) return null;
  let best: Cell = null;
  let most = 0;
  for (const [colour, count] of counts) {
    if (count > most) [best, most] = [colour, count];
  }
  return best;
}

/** A look's head and shoulders from the front, shrunk to `width` by `height` cells, top row first. */
function headOf(look: Look, width: number, height: number): Head {
  const art = hdArt(look, FACING);
  let top: number = CROP.bottom;
  for (let y = art.y0; y < CROP.bottom && top === CROP.bottom; y++) {
    for (let x = CROP.left; x < CROP.right; x++) if (art.get(x, y)) top = y;
  }
  const scale = Math.max((CROP.right - CROP.left) / width, (CROP.bottom - top) / height);
  const left = (CROP.left + CROP.right - scale * width) / 2;
  const cellAt = (x: number, y: number) => ({
    column: Math.floor((x - left) / scale),
    row: Math.floor((y - top) / scale),
  });
  const cells: Cell[] = [];
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const block: Cell[] = [];
      for (let y = Math.floor(top + row * scale); y < top + (row + 1) * scale; y++) {
        for (let x = Math.floor(left + column * scale); x < left + (column + 1) * scale; x++) {
          block.push(art.get(x, y));
        }
      }
      cells.push(modeOf(block));
    }
  }
  for (const eye of EYES) {
    const { column, row } = cellAt(eye, EYE_ROW);
    const index = row * width + column;
    if (row >= 0 && row < height && cells[index]) cells[index] = H.call.eyes;
  }
  const mouth = cellAt(MOUTH.x, MOUTH.y);
  return { cells, mouth: mouth.row < height ? mouth.row * width + mouth.column : -1 };
}

/** About two calls' faces, at each tile size. */
const heads = boundedCache<string, Head>(64);
function keptHead(look: Look, width: number, height: number): Head {
  const key = `${width}x${height}|${keyOf(look)}`;
  let head = heads.get(key);
  if (!head) {
    head = headOf(look, width, height);
    heads.set(key, head);
  }
  return head;
}

/**
 * The call on its part of a screen at `frame`: a tile per face, the one speaking framed, their
 * mouth moving; with fewer faces than tiles, the others empty; with nobody, strangers.
 */
export function paintCall(
  target: PixelTarget,
  { screen, ua, columns, rows }: CallSpot,
  call: Call,
  frame: number,
) {
  const { looks, speaking } = call.looks.length ? call : NOBODY;
  const width = Math.floor((screen.ub - ua) / columns);
  const height = Math.floor((screen.zb - screen.za) / rows);
  const speakers = Math.min(speaking, columns * rows);
  const talking = speakers ? Math.floor(frame / 20) % speakers : -1;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const index = row * columns + column;
      const left = ua + column * width;
      const bottom = screen.zb - (row + 1) * height;
      for (let a = left; a < left + width - 1; a++) {
        for (let z = bottom; z < bottom + height - 1; z++) {
          const edge =
            a === left || a === left + width - 2 || z === bottom || z === bottom + height - 2;
          onLeftFace(
            target,
            screen.v,
            a,
            a + 1,
            z,
            index === talking && edge ? H.call.speaking : H.call.tile,
          );
        }
      }
      const look = looks[index];
      if (!look) continue;
      const head = keptHead(look, width - 3, height - 3);
      const top = bottom + height - 3;
      head.cells.forEach((colour, cell) => {
        const across = cell % (width - 3);
        const down = Math.floor(cell / (width - 3));
        const mouthOpen = index === talking && cell === head.mouth && (frame >> 1) & 1;
        const shown = mouthOpen ? H.call.mouth : colour;
        if (shown)
          onLeftFace(target, screen.v, left + 1 + across, left + 2 + across, top - down, shown);
      });
    }
  }
}
