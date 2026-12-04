// Derived from OpenSpace src/room/cozy/home/index.ts and art.ts (MIT, see ../../NOTICE): the
// user's homes, each in a file of its own registered in HOMES, and what moves in them each frame.
// homes.test.ts checks every registered one.
import { ROOM_BOX } from "../../model/geometry.ts";
import { MotionLayer, colourMask, motionFrame, withinWall, type Pen } from "../ambiances/motion.ts";
import type { RoomLight } from "../decor.ts";
import type { CozyTime } from "../light.ts";
import { HOME_PALETTE as H } from "../palettes/home.ts";
import type { PixelGrid, PixelTarget } from "../pixels.ts";
import { paintCall, type Call } from "./call.ts";
import { chalet } from "./chalet.ts";
import { japonais } from "./japonais.ts";
import { paintScreen, viewColours, type HomeDesign } from "./kit.ts";
import { loft } from "./loft.ts";
import { studio } from "./studio.ts";

/** The homes, by their stable id, in the order a picker offers them. */
export const HOMES = { studio, loft, chalet, japonais } as const satisfies Readonly<
  Record<string, HomeDesign>
>;
export type HomeId = keyof typeof HOMES;
const DEFAULT_HOME: HomeId = "studio";
export const HOME_IDS = Object.keys(HOMES) as readonly HomeId[];

const NOBODY: Call = { looks: [], speaking: 0 };

const DESIGNS: Readonly<Record<string, HomeDesign | undefined>> = HOMES;

/** The home registered as `id`; the studio for none, or for one this build does not draw. */
export const designOfHome = (id: string | undefined): HomeDesign =>
  (id === undefined ? undefined : DESIGNS[id]) ?? HOMES[DEFAULT_HOME];

/** A home's motion each frame, `time` in ms: frozen at its first frame under reduced motion. */
export type HomeMotionPainter = (
  pen: Pen,
  time: number,
  reducedMotion: boolean,
  call?: Call,
) => void;

/**
 * What moves in a home over its art `back` at `mood`, its masks taken from it before its light:
 * its screens at work, its own motion, the team's call; `light` what its air is drawn through.
 */
export function homeMotion(
  design: HomeDesign,
  back: PixelGrid,
  light: RoomLight,
  mood: CozyTime,
): HomeMotionPainter {
  const layerOf = (colours: readonly string[]) =>
    new MotionLayer(colourMask(back, colours), colours);
  const screen = layerOf([H.screen]);
  const layers: Record<string, MotionLayer> = Object.fromEntries(
    Object.entries(design.motion?.masks ?? {}).map(([name, colours]) => [name, layerOf(colours)]),
  );
  if (design.glass) {
    const colours = viewColours(design.outside);
    layers.view = new MotionLayer(withinWall(colourMask(back, colours), design.glass), colours);
  }
  let pen: Pen | null = null;
  const air: PixelTarget = {
    set(x, y, colour) {
      const column = Math.floor(x);
      const row = Math.floor(y);
      if (!pen || column < 0 || row < 0 || column >= ROOM_BOX.width || row >= ROOM_BOX.height) {
        return;
      }
      pen.fillStyle = light && colour.startsWith("#") ? light(colour, column, row) : colour;
      pen.fillRect(column, row, 1, 1);
    },
  };
  const { call: spot } = design;
  return (target, time, reducedMotion, call) => {
    pen = target;
    screen.pen = target;
    for (const layer of Object.values(layers)) layer.pen = target;
    const frame = reducedMotion ? 0 : motionFrame(time);
    design.screens.forEach((shown, index) => {
      const end = shown === spot.screen ? spot.ua - 1 : shown.ub;
      paintScreen(screen, shown, frame + index * 30, end);
    });
    design.motion?.paint(layers, air, frame, mood);
    paintCall(screen, spot, call ?? NOBODY, frame);
  };
}

export type { Call } from "./call.ts";
export { callOf } from "./call.ts";
