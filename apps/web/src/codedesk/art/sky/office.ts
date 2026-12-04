// Derived from OpenSpace src/room/sky.ts (MIT, see ../../NOTICE): the offices' sky, the same as
// their windows' at the hour. Bands from its top to its horizon, stars and the moon at night, and
// the clouds of the day drifting a pixel at a time.
import { SKY_PALETTE as S } from "../palettes/sky.ts";
import {
  css,
  disc,
  mix,
  pick,
  rgb,
  type Context,
  type Rgb,
  type SkyDesign,
  type SkyLight,
} from "./kit.ts";

const BAND = 6;

function paintStars(context: Context, width: number, height: number, night: number) {
  const count = Math.round((width * height) / 260);
  const deep = Math.round(height * 0.75);
  context.fillStyle = S.star;
  for (let index = 0; index < count; index++) {
    const x = pick(`star-x${index}`, width);
    const y = pick(`star-y${index}`, deep);
    // Fewer and fainter toward the horizon, where the city's light washes them out.
    context.globalAlpha = night * (1 - y / deep) * (0.35 + pick(`star-b${index}`, 65) / 100);
    context.fillRect(x, y, 1, 1);
    if (index % 25 === 0) {
      context.globalAlpha *= 0.55;
      context.fillRect(x - 1, y, 1, 1);
      context.fillRect(x + 1, y, 1, 1);
      context.fillRect(x, y - 1, 1, 1);
      context.fillRect(x, y + 1, 1, 1);
    }
  }
  context.globalAlpha = 1;
}

function paintMoon(context: Context, x: number, y: number, strength: number, skyColour: Rgb) {
  const shown = Math.min(1, strength);
  context.fillStyle = S.moon;
  context.globalAlpha = shown * 0.07;
  disc(context, x, y, 12);
  disc(context, x, y, 9);
  context.globalAlpha = shown;
  context.fillStyle = S.moonDisk;
  disc(context, x, y, 6);
  // The crescent: the sky's own colour under the halo bites into the disc.
  const halo = 1 - (1 - shown * 0.07) ** 2;
  context.fillStyle = css(mix(skyColour, rgb(S.moon), halo));
  disc(context, x + 3, y - 2, 5);
  context.globalAlpha = 1;
}

function paintSky(context: Context, width: number, height: number, light: SkyLight) {
  const colourAt = (y: number) => mix(light.skyTop, light.skyBottom, Math.min(1, y / height));
  for (let y = 0; y < height; y += BAND) {
    context.fillStyle = css(colourAt(y + BAND / 2));
    context.fillRect(0, y, width, BAND);
  }
  const night = light.stars;
  if (night > 0.05) paintStars(context, width, height, night);
  const moonY = Math.round(height * 0.12);
  if (night > 0.3) {
    paintMoon(context, Math.round(width * 0.5), moonY, (night - 0.3) / 0.7, colourAt(moonY));
  }
}

/** Clouds by day: each drifts right at its own pace, the big ones faster, back from the left. */
export function paintClouds(
  context: Context,
  width: number,
  height: number,
  light: SkyLight,
  seconds: number,
) {
  const day = 1 - light.stars;
  if (day < 0.05) return;
  // At dawn and dusk the clouds take the horizon's colour.
  const lit = css(mix(rgb(S.cloud), light.skyBottom, 0.3));
  const shade = css(mix(rgb(S.cloudShade), light.skyBottom, 0.35));
  const count = Math.max(4, Math.round(width / 55));
  const span = width + 80;
  context.globalAlpha = day * 0.92;
  for (let index = 0; index < count; index++) {
    const size = 5 + pick(`cloud-s${index}`, 7);
    const puffs = 3 + pick(`cloud-p${index}`, 3);
    const start = ((index + pick(`cloud-x${index}`, 100) / 100) / count) * span;
    const pace = 0.3 + size * 0.05;
    const x = Math.round((start + seconds * pace) % span) - 40;
    const y = Math.round(height * (0.14 + pick(`cloud-y${index}`, 56) / 100));
    const length = puffs * size + size;
    context.fillStyle = shade;
    context.fillRect(x - size, y, length, 2);
    context.fillStyle = lit;
    for (let puff = 0; puff < puffs; puff++) {
      const radius = puff === 1 || puff === puffs - 2 ? size : Math.round(size * 0.7);
      disc(context, x + puff * size, y - radius + 2, radius);
    }
    context.fillRect(x - size, y - 1, length, 2);
  }
  context.globalAlpha = 1;
}

/** Clouds show by day only. */
export const cloudsShow = (light: SkyLight) => 1 - light.stars >= 0.05;

export const OFFICE_SKY: SkyDesign = {
  paint: paintSky,
  motion: (context, width, height, seconds, light) =>
    paintClouds(context, width, height, light, seconds),
  moves: cloudsShow,
};
