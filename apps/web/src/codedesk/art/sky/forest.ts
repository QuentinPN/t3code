// Derived from OpenSpace src/room/themes/forest-sky.ts (MIT, see ../../NOTICE): the sky behind the
// treehouse. A golden haze by day, the Sun and its beams slanting through, far trunks, treetops in
// layers, leaves hanging into the top corners; stars and the Moon at night. Moving: falling leaves,
// motes in the sun, fireflies at night.
import { FOREST_SKY as F } from "../palettes/sky.ts";
import {
  css,
  disc,
  dot,
  mix,
  noise,
  pick,
  rgb,
  type Context,
  type Rgb,
  type SkyDesign,
  type SkyLight,
} from "./kit.ts";

const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];
const dayOf = (light: SkyLight) => 1 - light.stars;
/** A colour of the forest at the hour: its day colour blended into its night one. */
const atHour = (day: string, night: string, light: SkyLight): Rgb =>
  mix(rgb(night), rgb(day), dayOf(light));

/** The sky's colour at a height, the hour's sky tinted toward the forest's. */
function skyAt(y: number, height: number, light: SkyLight): Rgb {
  const share = Math.min(1, y / height);
  const forest = mix(
    atHour(F.skyDayTop, F.skyNightTop, light),
    atHour(F.skyDayBottom, F.skyNightBottom, light),
    share,
  );
  return mix(mix(light.skyTop, light.skyBottom, share), forest, 0.4);
}

const SUN = { x: 0.8, y: 0.16 };
const MOON = { x: 0.2, y: 0.13 };

/** The beams of the Sun fanning down through the haze, dithered, faint. */
function paintBeams(context: Context, width: number, height: number, day: number) {
  const sun = { x: SUN.x * width, y: SUN.y * height };
  context.fillStyle = F.sunRay;
  context.globalAlpha = 0.18;
  for (let y = 0; y < height * 0.8; y++) {
    for (let x = 0; x < width; x++) {
      const angle = Math.atan2(y - sun.y, x - sun.x);
      const beam = Math.sin(angle * 23 + 1.3) * 0.5 + Math.sin(angle * 9) * 0.5;
      if (beam < 0.55) continue;
      const distance = Math.hypot(x - sun.x, y - sun.y) / height;
      const strength = (beam - 0.55) * 2.2 * Math.max(0, 1 - distance * 1.1) * day;
      if (pick(`beam${x},${y}`, 100) / 100 < strength * 0.5) context.fillRect(x, y, 1, 1);
    }
  }
  context.globalAlpha = 1;
}

function paintSun(context: Context, width: number, height: number, light: SkyLight) {
  const day = dayOf(light);
  const x = Math.round(SUN.x * width);
  const y = Math.round(SUN.y * height);
  // Low in the evening, the Sun takes the colour of the horizon.
  context.fillStyle = css(mix(rgb(F.sunGlow), light.skyBottom, light.stars * 1.5));
  for (const [radius, alpha] of [
    [22, 0.08],
    [15, 0.1],
    [10, 0.16],
  ] as const) {
    context.globalAlpha = alpha * day;
    disc(context, x, y, radius);
  }
  context.globalAlpha = day;
  context.fillStyle = css(mix(rgb(F.sun), light.skyBottom, light.stars * 1.2));
  disc(context, x, y, 6);
  context.globalAlpha = 1;
}

function paintNight(context: Context, width: number, height: number, light: SkyLight) {
  const night = light.stars;
  const count = Math.round((width * height) / 220);
  const deep = height * 0.6;
  context.fillStyle = F.star;
  for (let index = 0; index < count; index++) {
    const x = pick(`fstar-x${index}`, width);
    const y = pick(`fstar-y${index}`, Math.round(deep));
    context.globalAlpha = night * (0.3 + pick(`fstar-b${index}`, 70) / 100) * (1 - y / deep);
    context.fillRect(x, y, 1, 1);
    if (index % 28 === 0) {
      context.globalAlpha *= 0.5;
      context.fillRect(x - 1, y, 3, 1);
      context.fillRect(x, y - 1, 1, 3);
    }
  }
  context.globalAlpha = 1;
  if (night < 0.3) return;
  const x = Math.round(MOON.x * width);
  const y = Math.round(MOON.y * height);
  context.fillStyle = F.moon;
  for (const [radius, alpha] of [
    [16, 0.05],
    [11, 0.07],
  ] as const) {
    context.globalAlpha = alpha * night;
    disc(context, x, y, radius);
  }
  context.globalAlpha = night;
  disc(context, x, y, 7);
  context.fillStyle = F.moonShade;
  for (const [cx, cy] of [
    [x - 2, y + 1],
    [x + 2, y - 3],
    [x + 3, y + 2],
  ] as const) {
    disc(context, cx, cy, 1);
  }
  context.globalAlpha = 1;
}

/** Far trunks rising from the treetops into the haze, a branch or two. */
function paintFarTrunks(context: Context, width: number, height: number, light: SkyLight) {
  const trunk = atHour(F.canopyTrunk, F.canopyTrunkNight, light);
  for (const share of [0.05, 0.95]) {
    const middle = Math.round(share * width);
    for (let y = 0; y < height * 0.75; y++) {
      const haze = mix(trunk, skyAt(y, height, light), 0.08 + (y / height) * 0.3);
      const half = 6 + Math.round((y / height) * 5);
      const sway = Math.round(Math.sin(y / 40 + share * 10) * 3);
      for (let x = -half; x < half; x++) {
        const ridge = (x + half + Math.round(noise("bark", x, y, 4) * 3)) % 4 === 0;
        const colour = ridge
          ? mix(haze, BLACK, 0.12)
          : x < -half / 2
            ? mix(haze, WHITE, 0.08)
            : haze;
        context.fillStyle = css(colour);
        context.fillRect(middle + x + sway, y, 1, 1);
      }
    }
    for (const [side, from] of [
      [-1, 0.3],
      [1, 0.45],
    ] as const) {
      const start = Math.round(height * (from + share * 0.1));
      context.fillStyle = css(mix(trunk, skyAt(start, height, light), 0.25));
      for (let step = 0; step < height * 0.12; step++) {
        context.fillRect(middle + side * (3 + step), start - Math.round(step * 0.7), 2, 2);
      }
    }
  }
}

/** The leaves overhead, hanging into the top corners, strands of ivy hanging from them. */
function paintOverhang(context: Context, width: number, height: number, light: SkyLight) {
  const leaves = css(atHour(F.canopy[3], F.canopyNight[3], light));
  const lit = css(atHour(F.canopy[2], F.canopyNight[2], light));
  const reach = Math.round(width * 0.17);
  for (const side of [0, 1]) {
    for (let across = 0; across < reach; across++) {
      const x = side ? width - 1 - across : across;
      const share = 1 - across / reach;
      const depth = Math.round(
        height * (0.015 + share ** 2 * 0.1) +
          noise(`overhang${side}`, across, 0, 5) * height * 0.035,
      );
      for (let y = 0; y < depth; y++) {
        const speckle = pick(`oh${x},${y}`, 7);
        context.fillStyle = (y > depth - 2 && speckle < 3) || speckle === 0 ? lit : leaves;
        context.fillRect(x, y, 1, 1);
      }
      if (pick(`vine${side}${across}`, 14) === 0) {
        const length = Math.round(height * (0.04 + pick(`vinelength${side}${across}`, 10) / 100));
        for (let down = 0; down < length; down++) {
          context.fillStyle = down % 3 === 0 ? lit : leaves;
          context.fillRect(x + (down % 3 === 0 ? 1 : 0), depth + down, 1, 1);
        }
      }
    }
  }
}

interface Crown {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** The treetops below, from the far ones lost in the haze to the near ones, lit along their top. */
function paintTreetops(context: Context, width: number, height: number, light: SkyLight) {
  const day = dayOf(light);
  for (let layer = 0; layer < 4; layer++) {
    const base = height * (0.66 + layer * 0.085);
    const radius = Math.round(height * (0.05 + layer * 0.022));
    const colour = mix(
      atHour(F.canopy[layer] ?? F.canopy[0], F.canopyNight[layer] ?? F.canopyNight[0], light),
      skyAt(base, height, light),
      (3 - layer) * 0.16,
    );
    const shade = mix(colour, BLACK, 0.18);
    const rim = mix(colour, atHour(F.canopyLit, F.canopyLitNight, light), 0.55);
    const crowns: Crown[] = [];
    for (let x = -radius, index = 0; x < width + radius; x += Math.round(radius * 1.25), index++) {
      crowns.push({
        x: x + pick(`crownx${layer},${index}`, radius) - radius / 2,
        y: base - pick(`crowny${layer},${index}`, Math.max(1, radius)) + radius * 0.4,
        r: Math.round(radius * (0.75 + pick(`crown${layer},${index}`, 50) / 100)),
      });
    }
    for (let x = 0; x < width; x++) {
      let top = height;
      let owner = crowns[0];
      for (const crown of crowns) {
        const dx = x - crown.x;
        if (Math.abs(dx) > crown.r) continue;
        const y = crown.y - Math.sqrt(crown.r * crown.r - dx * dx);
        if (y < top) {
          top = y;
          owner = crown;
        }
      }
      if (!owner) continue;
      for (let y = Math.max(0, Math.round(top)); y < height; y++) {
        const fromTop = y - top;
        // Lit on the Sun's side of each crown, shaded on the other, leafy speckles all over.
        const side = (x - owner.x) / owner.r;
        const speckle = pick(`leaf${layer},${x},${y}`, 9);
        let paint = side > 0.35 && fromTop > 2 && y < owner.y + owner.r * 0.6 ? shade : colour;
        if (fromTop < 2 + (side > 0 ? 1 : 0) && day > 0.2) paint = rim;
        if (speckle === 0) paint = mix(paint, rim, 0.6);
        if (speckle === 1) paint = shade;
        context.fillStyle = css(paint);
        context.fillRect(x, y, 1, 1);
      }
    }
  }
}

function paintForestSky(context: Context, width: number, height: number, light: SkyLight) {
  for (let y = 0; y < height; y += 3) {
    context.fillStyle = css(skyAt(y + 1, height, light));
    context.fillRect(0, y, width, 3);
  }
  const day = dayOf(light);
  if (day > 0.05) {
    paintBeams(context, width, height, day);
    paintSun(context, width, height, light);
  }
  if (light.stars > 0.05) paintNight(context, width, height, light);
  paintFarTrunks(context, width, height, light);
  paintTreetops(context, width, height, light);
  paintOverhang(context, width, height, light);
}

/** Leaves tumbling down, motes of dust in the sun by day, fireflies over the treetops at night. */
function paintForestMotion(
  context: Context,
  width: number,
  height: number,
  seconds: number,
  light: SkyLight,
) {
  const day = dayOf(light);
  const leaves = Math.round(width / 28);
  context.globalAlpha = 0.95;
  for (let index = 0; index < leaves; index++) {
    const speed = 4 + pick(`fallspeed${index}`, 5);
    const y = Math.round((pick(`fally${index}`, height) + seconds * speed) % (height + 10)) - 5;
    const x =
      Math.round(
        (pick(`fallx${index}`, width) + seconds * 2 + Math.sin(seconds * 0.9 + index) * 7) %
          (width + 10),
      ) - 5;
    const autumn = F.autumn[index % F.autumn.length] ?? F.autumn[0];
    context.fillStyle = css(mix(rgb(F.canopyNight[0]), rgb(autumn), 0.25 + day * 0.75));
    const flat = Math.sin(seconds * 2.2 + index * 1.7) > 0;
    context.fillRect(x, y, flat ? 2 : 1, flat ? 1 : 2);
  }
  if (day > 0.2) {
    context.fillStyle = F.sunGlow;
    for (let index = 0; index < Math.round(width / 20); index++) {
      const x = Math.round(pick(`motex${index}`, width) + Math.sin(seconds * 0.3 + index) * 10);
      const y = Math.round(
        pick(`motey${index}`, Math.round(height * 0.7)) + Math.cos(seconds * 0.25 + index * 2) * 6,
      );
      context.globalAlpha = day * 0.5 * (0.5 + 0.5 * Math.sin(seconds * 1.1 + index));
      context.fillRect(x, y, 1, 1);
    }
  }
  if (light.stars > 0.2) {
    for (let index = 0; index < Math.round(width / 12); index++) {
      const x = Math.round(pick(`flyx${index}`, width) + Math.sin(seconds * 0.35 + index) * 14);
      const y = Math.round(
        height * 0.45 +
          pick(`flyy${index}`, Math.round(height * 0.5)) +
          Math.cos(seconds * 0.27 + index * 2) * 8,
      );
      const blink = Math.max(0, Math.sin(seconds * 1.4 + index * 2.3));
      context.globalAlpha = light.stars * blink;
      dot(context, x, y, F.firefly);
      context.globalAlpha = light.stars * blink * 0.3;
      context.fillStyle = F.fireflyGlow;
      context.fillRect(x - 1, y, 3, 1);
      context.fillRect(x, y - 1, 1, 3);
    }
  }
  context.globalAlpha = 1;
}

export const FOREST: SkyDesign = {
  paint: paintForestSky,
  motion: paintForestMotion,
  frameMs: 150,
};
