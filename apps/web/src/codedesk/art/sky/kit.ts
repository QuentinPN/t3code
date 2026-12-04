// Derived from OpenSpace src/room/lighting.ts and src/room/sky.ts (MIT, see ../../NOTICE): what the
// skies behind the rooms share. The light of the hour as a sky sees it, pixel helpers, and what an
// ambiance's sky is made of. One canvas pixel is a sky pixel.
import { hashOf, mixHash } from "../../model/hash.ts";
import { SKY_PALETTE as S } from "../palettes/sky.ts";
import { channelsOf } from "../pixels.ts";

export type Context = CanvasRenderingContext2D;
export type Rgb = readonly [number, number, number];

export interface SkyLight {
  readonly skyTop: Rgb;
  readonly skyBottom: Rgb;
  /** 0 by day, 1 in the middle of the night. */
  readonly stars: number;
  /** 0 (no light) to 1 (the midday sun): the sun, else the moon. */
  readonly beam: number;
}

/**
 * An ambiance's sky: what does not move, painted once per quarter of an hour and size, and what
 * does on a layer of its own, painted again every `frameMs` (`seconds` is 0 under reduced motion).
 */
export interface SkyDesign {
  paint(context: Context, width: number, height: number, light: SkyLight): void;
  motion(context: Context, width: number, height: number, seconds: number, light: SkyLight): void;
  /** Whether `motion` draws anything in this light; always when left out. */
  readonly moves?: (light: SkyLight) => boolean;
  /** How often `motion` is painted again; a second when left out. */
  readonly frameMs?: number;
}

export const rgb = (hex: string): Rgb => channelsOf(hex);
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];
export const css = ([r, g, b]: Rgb) => `rgb(${r}, ${g}, ${b})`;
const smooth = (t: number) => t * t * (3 - 2 * t);

const DAY = [
  { hour: 0, ...S.night, stars: 1 },
  { hour: 5, ...S.night, stars: 1 },
  { hour: 7, ...S.dawn, stars: 0.2 },
  { hour: 9, ...S.day, stars: 0 },
  { hour: 17, ...S.day, stars: 0 },
  { hour: 19.5, ...S.dusk, stars: 0.2 },
  { hour: 21.5, ...S.night, stars: 1 },
  { hour: 24, ...S.night, stars: 1 },
] as const;
const SUNRISE = 6.5;
const SUNSET = 20.5;

/** The sky's light at `hour` of the day, its minutes as a fraction; smooth between keyframes. */
export function skyLightAt(hour: number): SkyLight {
  const h = ((hour % 24) + 24) % 24;
  const next = DAY.findIndex((frame) => frame.hour > h);
  const from = DAY[Math.max(0, next - 1)] ?? DAY[0];
  const to = DAY[next === -1 ? DAY.length - 1 : next] ?? from;
  const t = to.hour === from.hour ? 0 : smooth((h - from.hour) / (to.hour - from.hour));
  const daylight =
    h > SUNRISE && h < SUNSET ? Math.sin((Math.PI * (h - SUNRISE)) / (SUNSET - SUNRISE)) : 0;
  const stars = from.stars + (to.stars - from.stars) * t;
  return {
    skyTop: mix(rgb(from.top), rgb(to.top), t),
    skyBottom: mix(rgb(from.bottom), rgb(to.bottom), t),
    stars,
    beam: Math.max(daylight, stars * 0.35),
  };
}

/** A stable number from 0 to n - 1 for a key. */
export const pick = (key: string, n: number) => mixHash(hashOf(key), 0) % n;

/** Smooth noise from 0 to 1: random values on a grid of `size` pixels, blended between them. */
export function noise(key: string, x: number, y: number, size: number): number {
  const gx = Math.floor(x / size);
  const gy = Math.floor(y / size);
  const fx = x / size - gx;
  const fy = y / size - gy;
  const at = (i: number, j: number) => pick(`${key}${gx + i},${gy + j}`, 1000) / 1000;
  const top = at(0, 0) + (at(1, 0) - at(0, 0)) * smooth(fx);
  const bottom = at(0, 1) + (at(1, 1) - at(0, 1)) * smooth(fx);
  return top + (bottom - top) * smooth(fy);
}

export function dot(context: Context, x: number, y: number, colour: string) {
  context.fillStyle = colour;
  context.fillRect(x, y, 1, 1);
}

/** A filled pixel disc. */
export function disc(context: Context, cx: number, cy: number, radius: number) {
  for (let dy = -radius; dy <= radius; dy++) {
    const half = Math.round(Math.sqrt(radius * radius - dy * dy));
    context.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
  }
}
