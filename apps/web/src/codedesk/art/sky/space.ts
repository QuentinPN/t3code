// Derived from OpenSpace src/room/themes/space.ts (MIT, see ../../NOTICE): the sky behind the
// space station. Deep space with the stars always out, a nebula, a ringed planet and the Earth's
// edge along the bottom, lit by day and dotted with cities at night; a satellite going by.
import { SPACE_SKY as S } from "../palettes/sky.ts";
import { tint } from "../pixels.ts";
import {
  css,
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

/** A pixel of the Earth: seas, land and clouds by day, dark with the cities lit by night. */
function earthAt(gx: number, gz: number, light: SkyLight, size: number): Rgb {
  const relief = noise("land", gx, gz, size * 2) * 0.65 + noise("coast", gx, gz, size / 2) * 0.35;
  const land = relief > 0.56;
  const cloud = noise("cloud", gx * 0.7, gz * 1.6, size) > 0.68;
  const day = cloud
    ? rgb(S.cloud)
    : rgb(land ? (relief > 0.68 ? S.landHigh : S.land) : relief < 0.36 ? S.oceanDeep : S.ocean);
  const night =
    land && pick(`city${gx},${gz}`, 5) === 0
      ? rgb(S.cityLights)
      : rgb(land ? S.landNight : S.oceanNight);
  return mix(day, night, Math.min(1, light.stars * 1.15));
}

/** Soft clouds of colour, dithered pixel by pixel so they stay pixel art. */
function paintNebula(context: Context, width: number, height: number) {
  const clouds = [
    { x: 0.22, y: 0.3, rx: 0.3, ry: 0.22, colour: S.nebula[0] },
    { x: 0.62, y: 0.52, rx: 0.34, ry: 0.18, colour: S.nebula[1] },
    { x: 0.4, y: 0.12, rx: 0.2, ry: 0.1, colour: S.nebula[2] },
  ];
  for (const cloud of clouds) {
    const cx = cloud.x * width;
    const cy = cloud.y * height;
    const rx = cloud.rx * width;
    const ry = cloud.ry * height;
    context.fillStyle = cloud.colour;
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(height, cy + ry); y++) {
      for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(width, cx + rx); x++) {
        const distance = Math.hypot((x - cx) / rx, (y - cy) / ry);
        if (distance >= 1) continue;
        const density = (1 - distance) ** 1.5;
        if (pick(`neb${x},${y}`, 100) / 100 < density * 0.7) {
          context.globalAlpha = 0.1 + density * 0.2;
          context.fillRect(x, y, 1, 1);
        }
      }
    }
  }
  context.globalAlpha = 1;
}

function paintRingedPlanet(context: Context, x: number, y: number, radius: number) {
  const ring = (front: boolean) => {
    context.fillStyle = S.ring;
    for (let step = 0; step < 360; step++) {
      const angle = (step / 360) * Math.PI * 2;
      const dy = Math.sin(angle) * radius * 0.45;
      if (dy > 0 !== front) continue;
      context.fillRect(
        Math.round(x + Math.cos(angle) * radius * 2),
        Math.round(y + dy - Math.cos(angle) * radius * 0.3),
        1,
        1,
      );
    }
  };
  ring(false);
  // A ball lit from the top left.
  const lit = tint(S.planet, 1.22);
  for (let py = Math.floor(y - radius); py <= Math.ceil(y + radius); py++) {
    for (let px = Math.floor(x - radius); px <= Math.ceil(x + radius); px++) {
      const nx = (px + 0.5 - x) / radius;
      const ny = (py + 0.5 - y) / radius;
      if (nx * nx + ny * ny > 1) continue;
      const toward = nx * 0.6 + ny * 0.5;
      dot(context, px, py, toward > 0.42 ? S.planetShade : toward < -0.62 ? lit : S.planet);
    }
  }
  ring(true);
}

/** The curve of the Earth along the bottom, under its blue edge of air. */
function paintEarthEdge(context: Context, width: number, height: number, light: SkyLight) {
  const radius = width * 1.1;
  const cx = width * 0.35;
  const cy = height + radius - height * 0.12;
  for (let y = Math.floor(height * 0.8); y < height; y++) {
    for (let x = 0; x < width; x++) {
      const distance = Math.hypot(x - cx, y - cy);
      if (distance > radius + 3) continue;
      if (distance > radius) {
        context.globalAlpha = (1 - light.stars * 0.6) * (1 - (distance - radius) / 3) * 0.8;
        context.fillStyle = S.atmosphere;
      } else context.fillStyle = css(earthAt(x, y, light, 14));
      context.fillRect(x, y, 1, 1);
      context.globalAlpha = 1;
    }
  }
}

function paintDeepSpace(context: Context, width: number, height: number, light: SkyLight) {
  for (let y = 0; y < height; y += 6) {
    context.fillStyle = css(mix(rgb(S.deepTop), rgb(S.deepBottom), Math.min(1, y / height)));
    context.fillRect(0, y, width, 6);
  }
  paintNebula(context, width, height);
  const count = Math.round((width * height) / 120);
  for (let index = 0; index < count; index++) {
    const x = pick(`space-x${index}`, width);
    const y = pick(`space-y${index}`, height);
    context.fillStyle = S.starTints[pick(`space-t${index}`, S.starTints.length)] ?? S.starTints[0];
    context.globalAlpha = 0.3 + pick(`space-b${index}`, 70) / 100;
    context.fillRect(x, y, 1, 1);
    if (index % 30 === 0) {
      context.globalAlpha *= 0.5;
      context.fillRect(x - 1, y, 3, 1);
      context.fillRect(x, y - 1, 1, 3);
    }
  }
  context.globalAlpha = 1;
  const planet = Math.max(8, Math.round(height * 0.04));
  paintRingedPlanet(context, Math.round(width * 0.84), Math.round(height * 0.18), planet);
  paintEarthEdge(context, width, height, light);
}

/** A satellite going by, its beacon blinking. */
function paintSpaceDrift(context: Context, width: number, height: number, seconds: number) {
  const x = Math.round(((seconds * 1.5) % (width + 40)) - 20);
  const y = Math.round(height * 0.36 - x * 0.04);
  context.fillStyle = S.satellitePanel;
  context.fillRect(x - 5, y, 4, 2);
  context.fillRect(x + 3, y, 4, 2);
  context.fillStyle = S.satellite;
  context.fillRect(x - 1, y, 1, 1);
  context.fillRect(x + 2, y, 1, 1);
  context.fillRect(x, y - 1, 2, 4);
  if (Math.floor(seconds) % 2 === 0) dot(context, x, y - 2, S.beacon);
}

export const SPACE: SkyDesign = { paint: paintDeepSpace, motion: paintSpaceDrift };
