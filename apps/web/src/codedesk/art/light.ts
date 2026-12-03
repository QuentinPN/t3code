// Derived from OpenSpace src/room/cozy/light.ts and time.ts (MIT, see ../NOTICE): the light baked
// into each pixel of a room's cached art. An ambient light multiplied over everything, lamps whose
// pools fall off in dithered bands, and what shines by itself (the sky, the screens) left as is.
import { iso } from "../model/geometry.ts";
import { OFFICE_PALETTE as C } from "./palettes/office.ts";
import { channelsOf, hexFrom } from "./pixels.ts";

export type Rgb = readonly [number, number, number];

/** The mood of the hour the rooms are drawn in. */
export type CozyTime = "day" | "dusk" | "night";

/** The mood of a local hour (0 to 23). */
export const cozyTimeOf = (hour: number): CozyTime =>
  hour >= 8 && hour < 18 ? "day" : hour >= 6 && hour < 21 ? "dusk" : "night";

export interface Lamp {
  readonly x: number;
  readonly y: number;
  readonly colour: Rgb;
  readonly reach: number;
  readonly flat: number;
  readonly steps: number;
}

export interface Lighting {
  readonly ambient: Rgb;
  readonly lamps: readonly Lamp[];
}

/** A lamp at (u, v), `z` up: `flat` how much flatter its pool is than wide, `steps` its bands. */
export function lamp(
  u: number,
  v: number,
  z: number,
  colour: Rgb,
  reach: number,
  flat = 0.6,
  steps = 4,
): Lamp {
  const { x, y } = iso(u, v, z);
  return { x, y, colour, reach, flat, steps };
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** What a colour becomes at (x, y) under a light; `glow`: the colours left as they are. */
export function lightingOf(
  { ambient, lamps }: Lighting,
  glow: ReadonlySet<string>,
): (colour: string, x: number, y: number) => string {
  const cache = new Map<string, string>();
  return (colour, x, y) => {
    if (glow.has(colour)) return colour;
    const threshold = 0.25 + (BAYER[(y & 3) * 4 + (x & 3)] ?? 0) / 32;
    const bands = lamps.map((light) => {
      const dx = (x - light.x) / light.reach;
      const dy = (y - light.y) / (light.reach * light.flat);
      const distance = Math.sqrt(dx * dx + dy * dy);
      return distance >= 1
        ? 0
        : Math.floor((1 - distance) ** 1.3 * light.steps + threshold) / light.steps;
    });
    const key = colour + bands.join();
    let lit = cache.get(key);
    if (!lit) {
      lit = hexFrom(
        channelsOf(colour).map((channel, index) =>
          lamps.reduce(
            (sum, light, which) => sum + channel * light.colour[index]! * (bands[which] ?? 0),
            channel * ambient[index]!,
          ),
        ),
      );
      cache.set(key, lit);
    }
    return lit;
  };
}

/** The sky's colours at every mood, and what shines in it: never darkened by a room's light. */
export const SKY_GLOW: readonly string[] = [
  ...C.sky.day,
  ...C.sky.dusk,
  ...C.sky.night,
  C.sky.sun,
  C.sky.sunLight,
  C.sky.sunLow,
  C.sky.sunLowLight,
  C.sky.moon,
  C.sky.moonShade,
  C.sky.star,
];
