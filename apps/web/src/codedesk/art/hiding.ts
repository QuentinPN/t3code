// Derived from OpenSpace src/room/cozy/home/art.ts (cutOuts, MIT, see ../NOTICE): someone walking
// a room's floor behind what stands there. What hides them (model/floor.ts hides) is cut out of
// the back layer once and kept with the room's art; each frame it is cut out of them, so the back
// layer, and what moves over it, shows there.
import { hides } from "../model/floor.ts";
import { iso, type Area, type Point } from "../model/geometry.ts";
import type { Standing } from "./decor.ts";
import { PixelGrid, roomGrid, trimmed, type Sprite } from "./pixels.ts";

/**
 * Where someone's sprite may reach round where it is drawn (feet, or hips seated), in pixels: a
 * person's whole box and the ring round it (people-hd/kit.ts BOX), a pet up on its bed.
 */
const REACH = { side: 21, up: 64, down: 8 } as const;

interface Mask {
  readonly cells: readonly boolean[];
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

function maskOf(thing: Standing): Mask {
  const own = roomGrid();
  thing.paint(own);
  const box = trimmed(own);
  return {
    cells: own.cells.map((cell) => cell !== null),
    x0: box.x0,
    x1: box.x0 + box.width,
    y0: box.y0,
    y1: box.y0 + box.height,
  };
}

const within = (area: Area, u: number, v: number) =>
  u >= area.u0 && u <= area.u1 && v >= area.v0 && v <= area.v1;

/** Where a thing hides people from: a plant or a lamp standing on a point, from its footprint. */
function areaOf({ area }: Standing, furniture: readonly Area[]): Area | undefined {
  if (!area || area.u0 !== area.u1 || area.v0 !== area.v1) return area;
  return furniture.find((box) => within(box, area.u0, area.v0)) ?? area;
}

/**
 * For someone walking at (u, v), the cells of `back` that the `things` hiding them there cover,
 * trimmed and made by `make`; null when none of them reaches their sprite. `furniture`: the
 * footprints people walk round. `back` is read when a cut is first made: lit by then.
 */
export function cutOuts<Cut>(
  back: PixelGrid,
  things: readonly Standing[],
  furniture: readonly Area[],
  make: (grid: PixelGrid) => Cut,
): (u: number, v: number) => Cut | null {
  const areas = things.map((thing) => areaOf(thing, furniture));
  const masks = new Map<number, Mask>();
  const made = new Map<string, Cut>();
  const mask = (index: number, thing: Standing) => {
    let found = masks.get(index);
    if (!found) {
      found = maskOf(thing);
      masks.set(index, found);
    }
    return found;
  };
  return (u, v) => {
    const feet = iso(u, v);
    const hiding: number[] = [];
    things.forEach((thing, index) => {
      const area = areas[index];
      if (!area || !hides(area, u, v)) return;
      const { x0, x1, y0, y1 } = mask(index, thing);
      const reaches =
        x0 <= feet.x + REACH.side &&
        feet.x - REACH.side < x1 &&
        y0 < feet.y + REACH.down &&
        feet.y - REACH.up < y1;
      if (reaches) hiding.push(index);
    });
    if (hiding.length === 0) return null;
    const key = hiding.join(",");
    let cut = made.get(key);
    if (cut === undefined) {
      const over = hiding.map((index) => masks.get(index)?.cells ?? []);
      const grid = new PixelGrid(back.x0, back.y0, back.width, back.height);
      grid.cells = back.cells.map((cell, index) =>
        over.some((cells) => cells[index]) ? cell : null,
      );
      cut = make(trimmed(grid));
      made.set(key, cut);
    }
    return cut;
  };
}

let scratch: CanvasRenderingContext2D | null | undefined;

/** Paints someone drawn round `at` with `paint`, but where `front` hides them. */
export function paintBehind(
  context: CanvasRenderingContext2D,
  at: Point,
  front: Sprite,
  paint: (target: CanvasRenderingContext2D) => void,
) {
  if (scratch === undefined) {
    const canvas = document.createElement("canvas");
    canvas.width = REACH.side * 2;
    canvas.height = REACH.up + REACH.down;
    scratch = canvas.getContext("2d");
  }
  if (!scratch) {
    paint(context);
    return;
  }
  const x = Math.round(at.x) - REACH.side;
  const y = Math.round(at.y) - REACH.up;
  scratch.setTransform(1, 0, 0, 1, 0, 0);
  scratch.clearRect(0, 0, scratch.canvas.width, scratch.canvas.height);
  scratch.setTransform(1, 0, 0, 1, -x, -y);
  paint(scratch);
  scratch.globalCompositeOperation = "destination-out";
  scratch.drawImage(front.canvas, front.x, front.y);
  scratch.globalCompositeOperation = "source-over";
  context.drawImage(scratch.canvas, x, y);
}
