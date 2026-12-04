// Derived from OpenSpace src/room/themes/beach-sky.ts and beach.ts (MIT, see ../../NOTICE): the
// sky behind the beach bar. Bright by day, pink and gold at sunset, starry at night, the sea along
// the bottom with the path of the sun or the moon on it; moving, soft clouds and gulls going by.
import { BEACH_SKY as B } from "../palettes/sky.ts";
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
import { cloudsShow, paintClouds } from "./office.ts";

const BAND = 4;
/** Where the horizon is, from the top. */
const HORIZON = 0.8;

/** The beach's light: a bluer, brighter sky by day. */
function beachLight(light: SkyLight): SkyLight {
  const day = light.beam * (1 - light.stars);
  return {
    ...light,
    skyTop: mix(light.skyTop, rgb(B.skyTop), day * 0.8),
    skyBottom: mix(light.skyBottom, rgb(B.skyBottom), day * 0.8),
  };
}

/** How low the sun is: 0 by day and at night, 1 when it touches the sea. */
const sunset = (light: SkyLight) =>
  light.stars < 0.6 && light.beam < 0.5
    ? Math.min(1, (0.5 - light.beam) * 4) * (1 - light.stars)
    : 0;

/** The sky's colour at a height (0 top, 1 at the horizon), a band of pink between at sunset. */
function skyAt(share: number, light: SkyLight): Rgb {
  const low = sunset(light);
  const middle = mix(mix(light.skyTop, light.skyBottom, 0.6), rgb(B.duskMiddle), low * 0.7);
  const bottom = mix(light.skyBottom, rgb(B.duskBottom), low * 0.6);
  return share < 0.6
    ? mix(light.skyTop, middle, share / 0.6)
    : mix(middle, bottom, (share - 0.6) / 0.4);
}

/** The sea's colour at a depth (0 at the horizon, 1 at the bottom). */
function seaAt(share: number, light: SkyLight): Rgb {
  const day = mix(rgb(B.oceanFar), rgb(B.oceanNear), share);
  const dusk = mix(day, rgb(B.oceanDusk), sunset(light) * 0.7);
  return mix(dusk, rgb(B.oceanNight), light.stars);
}

function paintHalo(
  context: Context,
  [x, y]: readonly [number, number],
  radius: number,
  strength: number,
  rings: readonly (readonly [number, number])[],
) {
  for (const [grow, alpha] of rings) {
    context.globalAlpha = strength * alpha;
    disc(context, x, y, Math.round(radius + grow));
  }
}

function paintSun(context: Context, x: number, y: number, radius: number, strength: number) {
  context.fillStyle = B.sunHalo;
  paintHalo(context, [x, y], radius, strength, [
    [radius * 2, 0.04],
    [radius, 0.08],
    [2, 0.16],
  ]);
  context.globalAlpha = strength;
  context.fillStyle = B.sun;
  disc(context, x, y, radius);
  context.globalAlpha = 1;
}

/** The sun at sunset, big and orange, sinking into the sea painted after it. */
function paintLowSun(
  context: Context,
  x: number,
  horizon: number,
  radius: number,
  strength: number,
) {
  const y = horizon + Math.round(radius * 0.3);
  context.fillStyle = B.sunLow;
  paintHalo(context, [x, y], radius, strength, [
    [radius * 1.6, 0.06],
    [radius * 0.8, 0.1],
    [2, 0.2],
  ]);
  context.globalAlpha = strength;
  disc(context, x, y, Math.round(radius));
  context.fillStyle = B.sunLowCore;
  disc(context, x - 1, y - 1, Math.round(radius * 0.7));
  context.globalAlpha = 1;
}

function paintMoon(context: Context, x: number, y: number, radius: number, strength: number) {
  context.fillStyle = B.moonHalo;
  paintHalo(context, [x, y], radius, strength, [
    [radius * 1.5, 0.05],
    [radius * 0.7, 0.07],
    [2, 0.12],
  ]);
  context.globalAlpha = strength;
  context.fillStyle = B.moon;
  disc(context, x, y, radius);
  context.globalAlpha = 1;
}

/** The sea: a line of haze, lines of swell, and the path of light toward the sun or the moon. */
function paintSea(
  context: Context,
  width: number,
  height: number,
  horizon: number,
  light: SkyLight,
  pathX: number,
) {
  const depth = height - horizon;
  for (let y = horizon; y < height; y++) {
    context.fillStyle = css(seaAt((y - horizon) / Math.max(1, depth), light));
    context.fillRect(0, y, width, 1);
  }
  context.fillStyle = css(mix(skyAt(1, light), rgb(B.horizon), 0.4 * (1 - light.stars)));
  context.fillRect(0, horizon, width, 1);
  const low = sunset(light);
  const glitter = light.stars > 0.3 ? B.glitterMoon : low > 0.2 ? B.glitterDusk : B.glitter;
  for (let y = horizon + 2; y < height; y += 2) {
    const share = (y - horizon) / Math.max(1, depth);
    // Swell: short light dashes, longer toward the viewer.
    for (let index = 0; index < width / 18; index++) {
      const x = pick(`swell${y},${index}`, width);
      context.globalAlpha = 0.25 + share * 0.25;
      context.fillStyle = B.seaLine;
      context.fillRect(x, y, 2 + Math.round(share * 4), 1);
    }
    const spread = 2 + share * width * 0.08;
    for (let index = 0; index < 5; index++) {
      const x = pathX + (pick(`path${y},${index}`, 200) / 100 - 1) * spread;
      context.globalAlpha = 0.85;
      context.fillStyle = glitter;
      context.fillRect(Math.round(x), y, 1 + pick(`len${y},${index}`, 3), 1);
    }
  }
  context.globalAlpha = 1;
}

function paintBeachSky(context: Context, width: number, height: number, hour: SkyLight) {
  const light = beachLight(hour);
  const horizon = Math.round(height * HORIZON);
  // Bands of colour, each blended into the next by a row of checkered pixels.
  for (let y = 0; y < horizon; y += BAND) {
    context.fillStyle = css(skyAt(y / horizon, light));
    context.fillRect(0, y, width, BAND);
    context.fillStyle = css(skyAt((y + BAND) / horizon, light));
    for (let x = y % 2; x < width; x += 2) context.fillRect(x, y + BAND - 1, 1, 1);
  }
  const night = light.stars;
  if (night > 0.05) {
    context.fillStyle = B.star;
    for (let index = 0; index < (width * horizon) / 240; index++) {
      const y = pick(`beach-sy${index}`, Math.round(horizon * 0.85));
      context.globalAlpha =
        night * (1 - y / horizon) * (0.4 + pick(`beach-star${index}`, 60) / 100);
      context.fillRect(pick(`beach-sx${index}`, width), y, 1, 1);
    }
    context.globalAlpha = 1;
  }
  const low = sunset(light);
  const sunX = Math.round(width * 0.86);
  const moonX = Math.round(width * 0.2);
  const radius = Math.max(5, Math.round(height * 0.03));
  if (night > 0.3) {
    paintMoon(context, moonX, Math.round(height * 0.14), radius, Math.min(1, (night - 0.3) / 0.5));
  } else if (low > 0.2) paintLowSun(context, sunX, horizon, radius * 2.2, low);
  else if (light.beam > 0.2) {
    paintSun(context, sunX, Math.round(height * 0.14), radius, Math.min(1, light.beam * 1.5));
  }
  paintSea(context, width, height, horizon, light, night > 0.3 ? moonX : sunX);
}

/** A gull, one letter a pixel: its wings flat, then up. */
const GULLS = [
  ["t.....t", ".ww.ww.", "...w..."],
  ["t.....t", ".w...w.", "..w.w..", "...w..."],
] as const;

/** The clouds of the day, and gulls gliding by, flapping now and then. */
function paintGulls(
  context: Context,
  width: number,
  height: number,
  seconds: number,
  hour: SkyLight,
) {
  const light = beachLight(hour);
  paintClouds(context, width, height, light, seconds);
  const day = 1 - light.stars;
  if (day < 0.1) return;
  context.globalAlpha = day;
  for (let index = 0; index < 4; index++) {
    const pace = 3 + pick(`gull-pace${index}`, 4);
    const span = width + 60;
    const x = Math.round((pick(`gull-x${index}`, span) + seconds * pace) % span) - 30;
    const y = Math.round(
      height * (0.12 + pick(`gull-y${index}`, 40) / 100) + Math.sin(seconds * 0.8 + index) * 2,
    );
    const flapping = Math.floor(seconds * 2.5 + index * 0.7) % 4 === 0;
    for (const [line, row] of GULLS[flapping ? 1 : 0].entries()) {
      [...row].forEach((letter, column) => {
        if (letter === ".") return;
        context.fillStyle = letter === "t" ? B.gullTip : B.gull;
        context.fillRect(x + column, y + line, 1, 1);
      });
    }
  }
  context.globalAlpha = 1;
}

export const BEACH: SkyDesign = {
  paint: paintBeachSky,
  motion: paintGulls,
  moves: cloudsShow,
  frameMs: 250,
};
