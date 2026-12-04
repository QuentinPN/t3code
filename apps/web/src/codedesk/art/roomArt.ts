// Derived from OpenSpace src/room/cozy/decor.ts (roomLayout, roomArt), lounge-art.ts and
// home/art.ts (MIT, see ../NOTICE): a room's static layers, painted once into offscreen canvases
// and kept until the mood of the hour changes. Each frame only draws them and the people.
import type { Festival } from "../model/festivals.ts";
import { deskPlace, onCouchAt } from "../model/geometry.ts";
import type { Room } from "../model/office.ts";
import {
  DEFAULT_AMBIANCE,
  designOf,
  type AmbianceDesign,
  type AmbianceMotion,
  type AmbianceScene,
} from "./ambiances/index.ts";
import {
  MotionLayer,
  colourMask,
  motionFrame,
  withinWall,
  type CellMask,
  type WallRect,
} from "./ambiances/motion.ts";
import { paintClockFace, type WallClock } from "./clock.ts";
import {
  OFFICE_GLASS,
  OFFICE_WINDOW,
  ROOM_CLOCK,
  SCREEN_GLOW,
  chairBackDepth,
  couchArmDepth,
  cozyDepth,
  paintBackDesk,
  paintChairBack,
  paintChairSeat,
  paintOutline,
  paintSideDesk,
  pieceGrid,
  roomLight,
  shapeOf,
  standing,
  toCanvas,
  type RoomLight,
  type Standing,
} from "./decor.ts";
import {
  FESTIVE_GLOW,
  PROJECT_FESTIVE_SPOT,
  festiveStanding,
  paintFestiveWalls,
} from "./festive.ts";
import { designOfHome, homeMotion, type Call, type HomeMotionPainter } from "./home/index.ts";
import type { HomeDesign } from "./home/kit.ts";
import {
  SKY_GLOW,
  homeLightAt,
  lightingOf,
  outsideAt,
  showOutside,
  type CozyTime,
} from "./light.ts";
import { cutOuts } from "./hiding.ts";
import { loungeLayers } from "./lounge.ts";
import { roomGrid, spriteOf, type PixelGrid, type Sprite } from "./pixels.ts";

export interface Piece extends Sprite {
  readonly depth: number;
  /** The seat whose chair back it is, which a deep sleeper tilts back (`reclined`). */
  readonly seat?: number;
}

export interface RoomArt {
  /** The floor, the walls and everything behind the people. */
  readonly back: HTMLCanvasElement;
  /** What may stand in front of someone seated: drawn in depth order with the people. */
  readonly pieces: readonly Piece[];
  /** What of `back` stands in front of someone walking at (u, v), if anything (hiding.ts). */
  readonly frontOf: (u: number, v: number) => Sprite | null;
  readonly clock: WallClock;
  /** A seat's chair back tilted back, drawn over its upright one (or instead of its piece). */
  readonly reclined: (seat: number) => Piece | null;
  /** What moves in its decor, drawn over `back` each frame (at home, the team's `call` too). */
  readonly motion:
    | ((
        context: CanvasRenderingContext2D,
        time: number,
        reducedMotion: boolean,
        call?: Call,
      ) => void)
    | null;
}

/** The cells of a room's back layer each layer of its motion draws over, taken before its light. */
export type MotionMasks = Record<
  string,
  { readonly mask: CellMask; readonly colours: readonly string[] }
>;

interface Layers {
  readonly back: PixelGrid;
  /** What stands on the floor in `back`. */
  readonly floor: readonly Standing[];
  readonly pieces: readonly (Standing & { readonly seat?: number })[];
  /** Each seat's chair back tilted back, by seat. */
  readonly reclined?: readonly Standing[];
  readonly light: RoomLight;
  readonly masks?: MotionMasks;
  readonly motion?: AmbianceMotion | undefined;
  readonly homeMotion?: HomeMotionPainter;
}

/** A project room's design, in the ambiance the office gave it (model/ambiance.ts). */
export const ambianceOf = (room: Room): AmbianceDesign =>
  designOf(room.kind === "project" ? room.ambiance : DEFAULT_AMBIANCE);

/** A project room's board as drawn on its wall: what a click on it falls on. */
export const boardShape = (design: AmbianceDesign) => shapeOf(design.paintBoard, design.paintBoard);

/** A light line round the board under the pointer. */
export const paintBoardOutline = (context: CanvasRenderingContext2D, design: AmbianceDesign) =>
  paintOutline(context, design.paintBoard, design.paintBoard);

/** A chair back's upper rows shifted left, the top most: tilted back, away from either desk. */
function tiltedBack(paint: (grid: PixelGrid) => void) {
  return (grid: PixelGrid) => {
    const own = roomGrid();
    paint(own);
    const rows: number[] = [];
    own.cells.forEach((cell, index) => {
      if (cell) rows.push(Math.floor(index / own.width));
    });
    const top = Math.min(...rows);
    const height = Math.max(...rows) - top + 1;
    own.cells.forEach((cell, index) => {
      if (!cell) return;
      const x = index % own.width;
      const y = Math.floor(index / own.width);
      const into = (y - top) / height;
      grid.set(x - (into < 0.25 ? 2 : into < 0.5 ? 1 : 0), y, cell);
    });
  };
}

/** A project room in its ambiance, before its light, and the cells its motion draws over. */
export function projectLayers(
  design: AmbianceDesign,
  lit: boolean,
  time: CozyTime,
  festival: Festival | null = null,
) {
  const back = roomGrid();
  const { layout, deskStyle: style } = design;
  design.paintRoom(back, time);
  design.paintBoard(back);
  design.paintDoor(back);
  paintClockFace(back, design.clock);
  if (festival) paintFestiveWalls(back, festival);
  design.dress(back);
  const floor: Standing[] = [...design.standing];
  // In front of whoever walks behind it.
  const pieces: (Standing & { readonly seat?: number })[] = festiveStanding(
    festival,
    PROJECT_FESTIVE_SPOT,
  );
  const reclined: Standing[] = [];
  for (const couch of layout.couches) {
    const [couchEnd, couchSide] = onCouchAt(couch, couch.depth, couch.length);
    floor.push(standing(couch.u, couchEnd, couch.v, couchSide, design.paintCouch));
    pieces.push({ depth: couchArmDepth(couch), paint: design.paintCouchArm });
  }
  layout.desks.forEach((desk, index) => {
    const place = deskPlace(desk);
    const seat = style.seats[index % style.seats.length] ?? style.top;
    floor.push(
      standing(place.u - 6, place.u + 6, place.v - 6, place.v + 6, (grid) =>
        paintChairSeat(grid, place.u, place.v, seat, style.chairBase, style.chairPole),
      ),
    );
    if (desk.kind === "back") {
      floor.push(
        standing(desk.u, desk.u + desk.length, desk.v, desk.v + 14, (grid) =>
          paintBackDesk(grid, desk, style),
        ),
      );
      const chairBack = (grid: PixelGrid) =>
        paintChairBack(
          grid,
          place.u - 5,
          place.u + 5,
          place.v + 5,
          place.v + 8,
          seat,
          11,
          4,
          style.chairPole,
        );
      const depth = chairBackDepth(place);
      pieces.push({ depth, paint: chairBack, seat: index });
      reclined[index] = { depth, paint: tiltedBack(chairBack) };
    } else {
      const chairBack = standing(place.u - 10, place.u - 6, place.v - 6, place.v + 6, (grid) =>
        paintChairBack(
          grid,
          place.u - 10,
          place.u - 6,
          place.v - 6,
          place.v + 6,
          seat,
          15,
          10,
          style.chairPole,
        ),
      );
      floor.push(chairBack);
      reclined[index] = { depth: chairBack.depth, paint: tiltedBack(chairBack.paint) };
      pieces.push({
        depth: cozyDepth(desk.u + 7, desk.v + desk.length / 2),
        paint: (grid) => paintSideDesk(grid, desk, style),
      });
    }
  });
  floor.sort((a, b) => a.depth - b.depth);
  for (const { paint } of floor) paint(back);
  const screens = layout.desks
    .filter((desk) => desk.kind === "back")
    .map((desk) => ({ u: desk.u + 21, v: desk.v + 6 }));
  const { lamp, glow, sky = [], ...own } = design.light;
  const roomLit = roomLight(lit, time, lamp, screens, [...SCREEN_GLOW, ...glow], own);
  const shine = new Set([...sky, ...(festival ? FESTIVE_GLOW : [])]);
  const light: RoomLight =
    roomLit && ((colour, x, y) => (shine.has(colour) ? colour : roomLit(colour, x, y)));
  const masks = motionMasks(back, design.motion, design.glass, sky);
  return { back, floor, pieces, reclined, light, masks, motion: design.motion };
}

/** The cells of `back` each layer of `motion` draws over: its view, the `sky` inside `glass`. */
function motionMasks(
  back: PixelGrid,
  motion: AmbianceMotion | undefined,
  glass: WallRect | undefined,
  sky: readonly string[],
): MotionMasks {
  const masks: MotionMasks = Object.fromEntries(
    Object.entries(motion?.masks ?? {}).map(([name, colours]) => [
      name,
      { mask: colourMask(back, colours), colours },
    ]),
  );
  if (motion && glass && !masks.view) {
    masks.view = { mask: withinWall(colourMask(back, sky), glass), colours: sky };
  }
  return masks;
}

/** A room's motion over its art: its layers made once, given the room's canvas each frame. */
function roomMotion(
  motion: AmbianceMotion | undefined,
  masks: MotionMasks,
  scene: AmbianceScene,
): RoomArt["motion"] {
  if (!motion) return null;
  const layers = Object.fromEntries(
    Object.entries(masks).map(([name, { mask, colours }]) => [
      name,
      new MotionLayer(mask, colours),
    ]),
  );
  return (context, time, reducedMotion) => {
    for (const layer of Object.values(layers)) layer.pen = context;
    motion.paint(layers, reducedMotion ? 0 : motionFrame(time), scene);
  };
}

function loungeArtLayers(lit: boolean, time: CozyTime, festival: Festival | null): Layers {
  const { back, floor, pieces, lamp, shining } = loungeLayers(time, festival);
  const roomLit = roomLight(lit, time, lamp, [], shining);
  const light: RoomLight =
    roomLit && festival
      ? (colour, x, y) => (FESTIVE_SHINE.has(colour) ? colour : roomLit(colour, x, y))
      : roomLit;
  // The offices' window, and its sky passing.
  const masks = motionMasks(back, OFFICE_WINDOW, OFFICE_GLASS, SKY_GLOW);
  return { back, floor, pieces, light, masks, motion: OFFICE_WINDOW };
}

const FESTIVE_SHINE: ReadonlySet<string> = new Set(FESTIVE_GLOW);

/** The user's home lit for `time` from its own mood, its window's view with it. */
export function homeLayers(design: HomeDesign, time: CozyTime, festival: Festival | null): Layers {
  const back = roomGrid();
  design.paint(back);
  for (const { paint } of design.standing) paint(back);
  paintClockFace(back, design.clock);
  if (festival) paintFestiveWalls(back, festival);
  const light = lightingOf(
    homeLightAt(design.lighting, design.outside.mood, time),
    new Set([...design.glow, ...SKY_GLOW, ...(festival ? FESTIVE_GLOW : [])]),
  );
  const motion = homeMotion(design, back, light, time);
  showOutside(back, outsideAt(design.outside, time));
  // In front of the pet when it walks behind it.
  const pieces = festiveStanding(festival, design.festiveSpot);
  const seat = design.layout.spots[0];
  if (design.chairBack && seat) {
    pieces.push({ depth: chairBackDepth(seat), paint: design.chairBack });
  }
  return { back, floor: design.standing, pieces, light, homeMotion: motion };
}

function build(room: Room, time: CozyTime, festival: Festival | null): RoomArt {
  const design = room.kind === "project" ? ambianceOf(room) : null;
  const layers: Layers =
    room.kind === "home"
      ? homeLayers(designOfHome(room.home), time, festival)
      : design
        ? projectLayers(design, room.lightsOn, time, festival)
        : loungeArtLayers(room.lightsOn, time, festival);
  const { back, floor, pieces, light, masks } = layers;
  const motion =
    layers.homeMotion ??
    (masks ? roomMotion(layers.motion, masks, { time, lit: room.lightsOn }) : null);
  const tilted = new Map<number, Piece | null>();
  const pieceOf = ({ depth, paint }: Standing) => {
    const grid = pieceGrid(depth, paint, floor);
    if (light) grid.recolour(light);
    return { depth, ...spriteOf(grid) };
  };
  return {
    back: toCanvas(back, light),
    pieces: pieces.map((piece) => ({
      ...pieceOf(piece),
      ...(piece.seat === undefined ? {} : { seat: piece.seat }),
    })),
    // Cut out of `back` once it is lit.
    frontOf: cutOuts(back, floor, room.layout.furniture, spriteOf),
    // Painted the first time someone sleeps deeply on the seat.
    reclined: (seat) => {
      if (!tilted.has(seat)) {
        const chair = layers.reclined?.[seat];
        tilted.set(seat, chair ? pieceOf(chair) : null);
      }
      return tilted.get(seat) ?? null;
    },
    clock: clockOf(room),
    motion,
  };
}

/** The clock on a room's wall. */
export const clockOf = (room: Room): WallClock =>
  room.kind === "home"
    ? designOfHome(room.home).clock
    : room.kind === "project"
      ? ambianceOf(room).clock
      : ROOM_CLOCK;

const keyOf = (room: Room) =>
  room.kind === "home"
    ? `home:${designOfHome(room.home).id}`
    : room.kind === "lounge"
      ? `lounge:${room.lightsOn}`
      : `project:${ambianceOf(room).id}:${room.lightsOn}`;

const built = new Map<string, RoomArt>();
let builtFor: { time: CozyTime; festival: Festival | null } | null = null;

/** A room's static layers at a mood and on a festival, painted the first time they are asked for. */
export function roomArt(room: Room, time: CozyTime, festival: Festival | null): RoomArt {
  if (time !== builtFor?.time || festival !== builtFor.festival) {
    built.clear();
    builtFor = { time, festival };
  }
  const key = keyOf(room);
  let art = built.get(key);
  if (!art) {
    art = build(room, time, festival);
    built.set(key, art);
  }
  return art;
}
