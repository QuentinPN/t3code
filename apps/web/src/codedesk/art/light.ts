// Derived from OpenSpace src/room/cozy/light.ts and time.ts (MIT, see ../NOTICE): the light baked
// into each pixel of a room's cached art. An ambient light multiplied over everything, lamps whose
// pools fall off in dithered bands, and what shines by itself (the sky, the screens) left as is. A
// home follows the hour from the mood it was drawn at, its window's view with it.
import { iso } from "../model/geometry.ts";
import { HOME_PALETTE } from "./palettes/home.ts";
import { OFFICE_PALETTE as C } from "./palettes/office.ts";
import { channelsOf, hexFrom, tint, type PixelGrid } from "./pixels.ts";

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

/** How strong the lamps shine at each mood: faint by day, full at night. */
const LAMP_STRENGTH: Readonly<Record<CozyTime, number>> = { day: 0.25, dusk: 0.7, night: 1 };

/**
 * A home's light at `time`, from its own light drawn at `mood`: the ambient light of that time,
 * tinted like the home's own (a warm home stays warm), its lamps as strong as that time wants.
 */
export function homeLightAt(own: Lighting, mood: CozyTime, time: CozyTime): Lighting {
  if (time === mood) return own;
  const base = HOME_PALETTE.light[mood];
  const target = HOME_PALETTE.light[time];
  const blend = (index: 0 | 1 | 2) =>
    target[index] * Math.min(1.08, Math.max(0.92, own.ambient[index] / base[index]));
  const factor = LAMP_STRENGTH[time] / LAMP_STRENGTH[mood];
  return {
    ambient: [blend(0), blend(1), blend(2)],
    lamps: own.lamps.map(({ colour: [r, g, b], ...light }) => ({
      ...light,
      colour: [r * factor, g * factor, b * factor],
    })),
  };
}

/**
 * What a window shows, as drawn at its mood: its sky top to bottom, the sun or the moon (disc,
 * light), its stars, a lit window beyond and the same unlit, what stands outside (`shade`).
 */
export interface Outside {
  readonly mood: CozyTime;
  readonly sky: readonly string[];
  readonly body?: readonly [string, string];
  readonly stars?: readonly string[];
  readonly lights?: { readonly on: string; readonly off: string };
  readonly shade?: readonly string[];
}

/** How bright what stands outside is at each mood, besides the room's light. */
const OUTSIDE_BRIGHTNESS: Readonly<Record<CozyTime, number>> = { day: 1, dusk: 0.8, night: 0.55 };

/**
 * What becomes of each colour of a window at `time`: nothing at its own mood; a star null (it
 * takes the sky beside it, showOutside).
 */
export function outsideAt(outside: Outside, time: CozyTime): Map<string, string | null> {
  const changes = new Map<string, string | null>();
  if (time === outside.mood) return changes;
  const sky = C.sky[time];
  const last = outside.sky.length - 1;
  outside.sky.forEach((colour, index) => {
    changes.set(colour, sky[last ? Math.round((index * (sky.length - 1)) / last) : 0] ?? colour);
  });
  if (outside.body) {
    const [disc, light] =
      time === "night"
        ? [C.sky.moon, C.sky.moonShade]
        : time === "dusk"
          ? [C.sky.sunLow, C.sky.sunLowLight]
          : [C.sky.sun, C.sky.sunLight];
    changes.set(outside.body[0], disc);
    changes.set(outside.body[1], light);
  }
  if (time !== "night") for (const star of outside.stars ?? []) changes.set(star, null);
  if (outside.lights) {
    changes.set(outside.lights.on, time === "day" ? outside.lights.off : outside.lights.on);
  }
  const brightness = Math.min(1.3, OUTSIDE_BRIGHTNESS[time] / OUTSIDE_BRIGHTNESS[outside.mood]);
  for (const colour of outside.shade ?? []) changes.set(colour, tint(colour, brightness));
  return changes;
}

/** A window's colours changed to `changes` (outsideAt); a star gone takes the sky beside it. */
export function showOutside(grid: PixelGrid, changes: ReadonlyMap<string, string | null>) {
  if (!changes.size) return;
  const before = grid.cells.slice();
  grid.recolour((colour, x, y) => {
    if (!changes.has(colour)) return colour;
    const next = changes.get(colour);
    if (next) return next;
    for (const dx of [-1, 1, -2, 2]) {
      const beside = before[(y - grid.y0) * grid.width + (x - grid.x0 + dx)];
      const sky = beside ? changes.get(beside) : null;
      if (sky) return sky;
    }
    return colour;
  });
}
