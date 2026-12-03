// Derived from OpenSpace src/room/cozy/decor.ts (roomLayout, roomArt), lounge-art.ts and
// home/art.ts (MIT, see ../NOTICE): a room's static layers, painted once into offscreen canvases
// and kept until the mood of the hour changes. Each frame only draws them and the people.
import { deskPlace, onCouchAt } from "../model/geometry.ts";
import type { Room } from "../model/office.ts";
import { AMBIANCES, DEFAULT_AMBIANCE, type AmbianceDesign } from "./ambiances/index.ts";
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
import { HOMES, DEFAULT_HOME } from "./home/index.ts";
import { SKY_GLOW, lightingOf, type CozyTime } from "./light.ts";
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
}

interface Layers {
  readonly back: PixelGrid;
  readonly floor: readonly Standing[];
  readonly pieces: readonly Standing[];
  readonly light: RoomLight;
}

export const ambianceOf = (_room: Room): AmbianceDesign => AMBIANCES[DEFAULT_AMBIANCE];

/** A project room in its ambiance, before its light. */
function projectLayers(design: AmbianceDesign, lit: boolean, time: CozyTime): Layers {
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
  const light = roomLight(lit, time, design.light.lamp, screens, [
    ...SCREEN_GLOW,
    ...design.light.glow,
  ]);
  return { back, floor, pieces, light };
}

function loungeArtLayers(lit: boolean, time: CozyTime): Layers {
  const { back, floor, pieces, lamp, shining } = loungeLayers(time);
  return { back, floor, pieces, light: roomLight(lit, time, lamp, [], shining) };
}

function homeLayers(): Layers {
  const design = HOMES[DEFAULT_HOME];
  const back = roomGrid();
  design.paint(back);
  paintClockFace(back, design.clock);
  return {
    back,
    floor: [],
    pieces: [],
    light: lightingOf(design.lighting, new Set([...design.glow, ...SKY_GLOW])),
  };
}

function build(room: Room, time: CozyTime): RoomArt {
  const layers =
    room.kind === "home"
      ? homeLayers()
      : room.kind === "lounge"
        ? loungeArtLayers(room.lightsOn, time)
        : projectLayers(ambianceOf(room), room.lightsOn, time);
  const { back, floor, pieces, light } = layers;
  const design = room.kind === "project" ? ambianceOf(room) : null;
  return {
    back: toCanvas(back, light),
    pieces: pieces.map(({ depth, paint }) => ({
      depth,
      canvas: toCanvas(pieceGrid(depth, paint, floor), light),
    })),
    clock: room.kind === "home" ? HOMES[DEFAULT_HOME].clock : (design?.clock ?? ROOM_CLOCK),
  };
}

const keyOf = (room: Room) =>
  room.kind === "home"
    ? `home:${DEFAULT_HOME}`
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
