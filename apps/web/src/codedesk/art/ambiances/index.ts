// Derived from OpenSpace src/room/cozy/ambiance/index.ts (MIT, see ../../NOTICE): the looks of a
// project room, each in a file of its own registered in AMBIANCES. An ambiance says what its room
// is made of and where; the shared painters draw it and the floor walks it from that alone.
// ambiances.test.ts checks every registered one.
import type { RoomLayout } from "../../model/layouts.ts";
import type { WallClock } from "../clock.ts";
import type { DeskStyle, Standing } from "../decor.ts";
import type { CozyTime } from "../light.ts";
import type { Painter, PixelGrid } from "../pixels.ts";
import { office } from "./office.ts";

export interface AmbianceDesign {
  readonly id: string;
  /** Where things stand, people sit and the door is: its desks, couch and door are drawn there. */
  readonly layout: RoomLayout;
  readonly deskStyle: DeskStyle;
  /** The couch's body, and its front arm (in front of whoever sits at that end). */
  readonly paintCouch: Painter;
  readonly paintCouchArm: Painter;
  readonly paintDoor: Painter;
  readonly paintBoard: Painter;
  readonly clock: WallClock;
  /** The floor, the walls and the window at `time`. */
  paintRoom(grid: PixelGrid, time: CozyTime): void;
  /** Once the board, the door and the clock are up: what hangs in front of them, what lies flat. */
  dress(grid: PixelGrid): void;
  /** What stands on the floor besides the desks, their chairs and the couch. */
  readonly standing: readonly Standing[];
  readonly light: {
    /** Where its floor lamp stands, lit at dusk and at night. */
    readonly lamp: { readonly u: number; readonly v: number };
    /** Besides the screens: never darkened while someone is there. */
    readonly glow: readonly string[];
  };
}

export const AMBIANCES = { office } as const satisfies Readonly<Record<string, AmbianceDesign>>;
export type AmbianceId = keyof typeof AMBIANCES;
export const DEFAULT_AMBIANCE: AmbianceId = "office";
