// Derived from OpenSpace src/room/cozy/decor.ts (roomLayout, roomArt), lounge-art.ts and
// home/art.ts (MIT, see ../NOTICE): a room's static layers, painted once into offscreen canvases
// and kept until the mood of the hour changes. Each frame only draws them and the people.
import { deskPlace, onCouchAt } from "../model/geometry.ts";
import type { HomeRoom, Room } from "../model/office.ts";
import {
  DEFAULT_AMBIANCE,
  designOf,
  type AmbianceDesign,
  type AmbianceScene,
} from "./ambiances/index.ts";
import {
  MotionLayer,
  colourMask,
  motionFrame,
  withinWall,
  type CellMask,
} from "./ambiances/motion.ts";
import { paintClockFace, type WallClock } from "./clock.ts";
import {
  ROOM_CLOCK,
  SCREEN_GLOW,
  couchArmDepth,
  cozyDepth,
  paintBackDesk,
  paintChairBack,
  paintChairSeat,
  paintSideDesk,
  pieceGrid,
  roomLight,
  standing,
  toCanvas,
  type RoomLight,
  type Standing,
} from "./decor.ts";
import { designOfHome, homeMotion, type Call, type HomeMotionPainter } from "./home/index.ts";
import {
  SKY_GLOW,
  homeLightAt,
  lightingOf,
  outsideAt,
  showOutside,
  type CozyTime,
} from "./light.ts";
import { loungeLayers } from "./lounge.ts";
import { roomGrid, type PixelGrid } from "./pixels.ts";

export interface Piece {
  readonly depth: number;
  readonly canvas: HTMLCanvasElement;
}

export interface RoomArt {
  /** The floor, the walls and everything behind the people. */
  readonly back: HTMLCanvasElement;
  /** What may stand in front of someone seated: drawn in depth order with the people. */
  readonly pieces: readonly Piece[];
  readonly clock: WallClock;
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
  readonly floor: readonly Standing[];
  readonly pieces: readonly Standing[];
  readonly light: RoomLight;
  readonly masks?: MotionMasks;
  readonly homeMotion?: HomeMotionPainter;
}

/** A project room's design, in the ambiance the office gave it (model/ambiance.ts). */
export const ambianceOf = (room: Room): AmbianceDesign =>
  designOf(room.kind === "project" ? room.ambiance : DEFAULT_AMBIANCE);

/** A project room in its ambiance, before its light, and the cells its motion draws over. */
export function projectLayers(design: AmbianceDesign, lit: boolean, time: CozyTime) {
  const back = roomGrid();
  const { layout, deskStyle: style } = design;
  design.paintRoom(back, time);
  design.paintBoard(back);
  design.paintDoor(back);
  paintClockFace(back, design.clock);
  design.dress(back);
  const floor: Standing[] = [...design.standing];
  const pieces: Standing[] = [];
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
      pieces.push({
        depth: cozyDepth(place.u, place.v + 6),
        paint: (grid) =>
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
          ),
      });
    } else {
      floor.push(
        standing(place.u - 10, place.u - 6, place.v - 6, place.v + 6, (grid) =>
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
        ),
      );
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
  const shine = new Set(sky);
  const light: RoomLight =
    roomLit && ((colour, x, y) => (shine.has(colour) ? colour : roomLit(colour, x, y)));
  const masks: MotionMasks = Object.fromEntries(
    Object.entries(design.motion?.masks ?? {}).map(([name, colours]) => [
      name,
      { mask: colourMask(back, colours), colours },
    ]),
  );
  if (design.motion && design.glass && !masks.view) {
    masks.view = { mask: withinWall(colourMask(back, sky), design.glass), colours: sky };
  }
  return { back, floor, pieces, light, masks };
}

/** A room's motion over its art: its layers made once, given the room's canvas each frame. */
function roomMotion(
  design: AmbianceDesign,
  masks: MotionMasks,
  scene: AmbianceScene,
): RoomArt["motion"] {
  const motion = design.motion;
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

function loungeArtLayers(lit: boolean, time: CozyTime): Layers {
  const { back, floor, pieces, lamp, shining } = loungeLayers(time);
  return { back, floor, pieces, light: roomLight(lit, time, lamp, [], shining) };
}

/** The user's home lit for `time` from its own mood, its window's view with it. */
function homeLayers(room: HomeRoom, time: CozyTime): Layers {
  const design = designOfHome(room.home);
  const back = roomGrid();
  design.paint(back);
  paintClockFace(back, design.clock);
  const light = lightingOf(
    homeLightAt(design.lighting, design.outside.mood, time),
    new Set([...design.glow, ...SKY_GLOW]),
  );
  const motion = homeMotion(design, back, light, time);
  showOutside(back, outsideAt(design.outside, time));
  return { back, floor: [], pieces: [], light, homeMotion: motion };
}

function build(room: Room, time: CozyTime): RoomArt {
  const design = room.kind === "project" ? ambianceOf(room) : null;
  const layers: Layers =
    room.kind === "home"
      ? homeLayers(room, time)
      : design
        ? projectLayers(design, room.lightsOn, time)
        : loungeArtLayers(room.lightsOn, time);
  const { back, floor, pieces, light, masks } = layers;
  const motion =
    layers.homeMotion ??
    (design && masks ? roomMotion(design, masks, { time, lit: room.lightsOn }) : null);
  return {
    back: toCanvas(back, light),
    pieces: pieces.map(({ depth, paint }) => ({
      depth,
      canvas: toCanvas(pieceGrid(depth, paint, floor), light),
    })),
    clock: room.kind === "home" ? designOfHome(room.home).clock : (design?.clock ?? ROOM_CLOCK),
    motion,
  };
}

const keyOf = (room: Room) =>
  room.kind === "home"
    ? `home:${designOfHome(room.home).id}`
    : room.kind === "lounge"
      ? `lounge:${room.lightsOn}`
      : `project:${ambianceOf(room).id}:${room.lightsOn}`;

const built = new Map<string, RoomArt>();
let builtFor: CozyTime | null = null;

/** A room's static layers at a mood, painted the first time they are asked for. */
export function roomArt(room: Room, time: CozyTime): RoomArt {
  if (time !== builtFor) {
    built.clear();
    builtFor = time;
  }
  const key = keyOf(room);
  let art = built.get(key);
  if (!art) {
    art = build(room, time);
    built.set(key, art);
  }
  return art;
}
