// Derived from OpenSpace src/room/themes/pirate-sky.ts (MIT, see ../../NOTICE): the sky behind the
// galleon. The sky of the hour over the open sea, a far island with its palms, a rock, the moon and
// its path on the water at night; moving, clouds, gulls, glints on the waves and a far ship.
import { PIRATE_SKY as P, SKY_PALETTE } from "../palettes/sky.ts";
import {
  css,
  disc,
  dot,
  mix,
  pick,
  rgb,
  type Context,
  type Rgb,
  type SkyDesign,
  type SkyLight,
} from "./kit.ts";

/** Where the sea meets the sky, as a share of the height. */
const HORIZON = 0.45;

/** The sea's colour at a depth below the horizon (0 there, 1 at the bottom). */
function seaAt(depth: number, light: SkyLight): Rgb {
  const day = mix(
    mix(rgb(P.seaLight), rgb(P.seaDay), Math.min(1, depth * 3)),
    rgb(P.seaDeep),
    depth,
  );
  const water = mix(day, rgb(P.seaNight), light.stars);
  // Near the horizon the sea mirrors the sky.
  return mix(water, light.skyBottom, Math.max(0, 0.45 - depth) * 0.9);
}

/** An island on the horizon: a sandy foot, a green hump, palms leaning out, pale with distance. */
function island(
  context: Context,
  x: number,
  horizon: number,
  size: number,
  light: SkyLight,
  palms: number,
) {
  const haze = (colour: string) =>
    css(mix(mix(rgb(colour), light.skyBottom, 0.3), rgb(P.islandNight), light.stars * 0.9));
  for (let across = -size; across <= size; across++) {
    const share = Math.abs(across) / size;
    const height = Math.round((1 - share ** 1.6) * size * 0.32 + Math.sin(across * 0.7) * 0.6);
    for (let up = 0; up <= height; up++) {
      dot(
        context,
        x + across,
        horizon - up,
        up === 0 && share < 0.95 ? haze(P.sand) : haze(P.island),
      );
    }
  }
  for (let palm = 0; palm < palms; palm++) {
    const foot = x + Math.round((palm - (palms - 1) / 2) * size * 0.35);
    const base = horizon - Math.round(size * 0.28);
    const lean = palm % 2 ? 1 : -1;
    const height = Math.round(size * 0.4) + palm * 2;
    for (let up = 0; up < height; up++) {
      dot(
        context,
        foot + Math.round((lean * up * up) / (height * 3)),
        base - up,
        haze(P.palmTrunk),
      );
    }
    const top = { x: foot + Math.round((lean * height) / 3), y: base - height };
    for (const [dx, dy] of [
      [-3, 1],
      [-2, 0],
      [-1, 0],
      [0, -1],
      [1, 0],
      [2, 0],
      [3, 1],
      [-4, 2],
      [4, 2],
      [0, 0],
      [-1, -1],
      [1, -1],
    ] as const) {
      dot(context, top.x + dx, top.y + dy, haze(P.palm));
    }
  }
}

/** A rock standing out of the sea, dark against it. */
function rock(context: Context, x: number, horizon: number, size: number, light: SkyLight) {
  const colour = css(
    mix(mix(rgb(P.islandFar), light.skyBottom, 0.35), rgb(P.islandNight), light.stars * 0.9),
  );
  for (let across = -size; across <= size; across++) {
    const height = Math.round((1 - Math.abs(across) / size) * size * 0.8 + (across < 0 ? 1 : 0));
    for (let up = 0; up <= height; up++) dot(context, x + across, horizon - up, colour);
  }
}

function paintSeaAndSky(context: Context, width: number, height: number, light: SkyLight) {
  const horizon = Math.round(height * HORIZON);
  for (let y = 0; y < horizon; y += 3) {
    context.fillStyle = css(mix(light.skyTop, light.skyBottom, Math.min(1, (y / horizon) ** 1.3)));
    context.fillRect(0, y, width, 3);
  }
  for (let y = horizon; y < height; y++) {
    context.fillStyle = css(seaAt((y - horizon) / (height - horizon), light));
    context.fillRect(0, y, width, 1);
  }
  const night = light.stars;
  if (night > 0.05) {
    const count = Math.round((width * horizon) / 200);
    for (let index = 0; index < count; index++) {
      const x = pick(`pirate-star${index}`, width);
      const y = pick(`pirate-stary${index}`, horizon - 6);
      context.globalAlpha =
        night * (1 - y / horizon) * (0.4 + pick(`pirate-starb${index}`, 60) / 100);
      dot(context, x, y, SKY_PALETTE.star);
    }
    context.globalAlpha = 1;
  }
  const moon = { x: Math.round(width * 0.74), y: Math.round(height * 0.13) };
  const moonShown = Math.min(1, (night - 0.3) / 0.5);
  if (night > 0.3) {
    context.fillStyle = P.moonPath;
    context.globalAlpha = moonShown * 0.08;
    disc(context, moon.x, moon.y, 13);
    disc(context, moon.x, moon.y, 9);
    context.globalAlpha = moonShown;
    disc(context, moon.x, moon.y, 6);
    context.fillStyle = css(mix(light.skyTop, rgb(P.moonPath), 0.12));
    disc(context, moon.x + 3, moon.y - 2, 5);
    context.globalAlpha = 1;
  }
  island(
    context,
    Math.round(width * 0.07),
    horizon,
    Math.max(10, Math.round(width / 22)),
    light,
    3,
  );
  island(context, Math.round(width * 0.9), horizon, Math.max(5, Math.round(width / 60)), light, 1);
  rock(context, Math.round(width * 0.97), horizon, Math.max(4, Math.round(width / 70)), light);
  // The waves: lit dashes and their troughs, longer and further apart toward the bottom.
  for (let y = horizon + 2; y < height; y += 2) {
    const depth = (y - horizon) / (height - horizon);
    const length = 2 + Math.round(depth * 7);
    const water = seaAt(depth, light);
    const crest = css(
      mix(water, rgb(night > 0.5 ? P.seaNightLight : P.seaLight), 0.45 + depth * 0.2),
    );
    const trough = css(mix(water, rgb(P.seaNight), 0.25));
    for (
      let x = -pick(`row${y}`, length * 3);
      x < width;
      x += length * 3 + pick(`gap${y},${x}`, length * 2 + 4)
    ) {
      context.fillStyle = crest;
      context.fillRect(x, y, length, 1);
      context.fillStyle = trough;
      context.fillRect(x + 1, y + 1, length, 1);
    }
  }
  if (night > 0.3) {
    context.globalAlpha = moonShown * 0.8;
    context.fillStyle = P.moonPath;
    for (let y = horizon + 1; y < height; y++) {
      const depth = (y - horizon) / (height - horizon);
      const spread = 3 + depth * 24;
      for (let dash = 0; dash < 2 + depth * 3; dash++) {
        const length = 1 + pick(`moonlen${y},${dash}`, 2 + Math.round(depth * 5));
        const x = Math.round(
          moon.x - spread + (pick(`moondash${y},${dash}`, 1000) / 1000) * spread * 2,
        );
        context.fillRect(x, y, length, 1);
      }
    }
    context.globalAlpha = 1;
  }
}

/** A gull, three frames of its wings (one letter a pixel): up, level, down. */
const GULL = [
  ["#.....#", ".#...#.", "..#.#..", "...#..."],
  [".......", "##...##", "..###..", "...#..."],
  [".......", "...#...", ".##.##.", "#.....#"],
] as const;

/** Clouds above the horizon, gulls by day, glints on the waves, a far ship on the horizon. */
function paintSeaMotion(
  context: Context,
  width: number,
  height: number,
  seconds: number,
  light: SkyLight,
) {
  const horizon = Math.round(height * HORIZON);
  const day = 1 - light.stars;
  const lit = css(
    mix(mix(rgb(SKY_PALETTE.cloud), light.skyBottom, 0.3), rgb(P.seaNightLight), light.stars),
  );
  const shade = css(
    mix(mix(rgb(SKY_PALETTE.cloudShade), light.skyBottom, 0.35), rgb(P.seaNight), light.stars),
  );
  const count = Math.max(3, Math.round(width / 70));
  const span = width + 80;
  context.globalAlpha = 0.35 + day * 0.55;
  for (let index = 0; index < count; index++) {
    const size = 4 + pick(`pcloud-s${index}`, 6);
    const puffs = 3 + pick(`pcloud-p${index}`, 3);
    const start = ((index + pick(`pcloud-x${index}`, 100) / 100) / count) * span;
    const x = Math.round((start + seconds * (0.25 + size * 0.04)) % span) - 40;
    const y = Math.round(horizon * (0.12 + pick(`pcloud-y${index}`, 60) / 100));
    const length = puffs * size + size;
    context.fillStyle = shade;
    context.fillRect(x - size, y, length, 2);
    context.fillStyle = lit;
    for (let puff = 0; puff < puffs; puff++) {
      const radius = puff % 2 ? size : Math.round(size * 0.7);
      disc(context, x + puff * size, y - radius + 2, radius);
    }
    context.fillRect(x - size, y - 1, length, 2);
  }
  context.globalAlpha = 1;
  const ship = Math.round(((seconds * 0.6) % (width + 30)) - 15);
  context.fillStyle = css(
    mix(mix(rgb(P.hullFar), light.skyBottom, 0.3), rgb(P.islandNight), light.stars),
  );
  context.fillRect(ship - 4, horizon - 1, 9, 1);
  context.fillRect(ship - 3, horizon, 7, 1);
  context.fillStyle = css(
    mix(mix(rgb(P.sail), light.skyBottom, 0.25), rgb(P.seaNightLight), light.stars),
  );
  for (const [x, top] of [
    [-2, 4],
    [1, 6],
    [3, 3],
  ] as const) {
    context.fillRect(ship + x, horizon - 1 - top, 2, top - 1);
  }
  dot(context, ship + 1, horizon - 8, P.flag);
  // Glints on the waves, a new set every beat.
  const beat = Math.floor(seconds * 2);
  context.globalAlpha = 0.4 + day * 0.5;
  for (let index = 0; index < Math.round(width / 12); index++) {
    const x = pick(`seaglint-x${index},${beat}`, width);
    const y = horizon + 2 + pick(`seaglint-y${index},${beat}`, height - horizon - 2);
    dot(context, x, y, light.stars > 0.5 ? P.moonPath : P.glint);
    if (index % 3 === 0) {
      dot(context, x - 1, y, P.glint);
      dot(context, x + 1, y, P.glint);
    }
  }
  context.globalAlpha = 1;
  if (day < 0.3) return;
  context.globalAlpha = Math.min(1, day * 1.2);
  for (let index = 0; index < 4; index++) {
    const speed = 2 + pick(`gull-v${index}`, 3);
    const x = Math.round((pick(`gull-x${index}`, width) + seconds * speed) % (width + 20)) - 10;
    const y = Math.round(
      horizon * (0.25 + pick(`gull-y${index}`, 45) / 100) + Math.sin(seconds / 2 + index) * 3,
    );
    const step = Math.floor(seconds * 4 + index);
    const frame = GULL[step % 4 === 3 ? 1 : step % 3] ?? GULL[1];
    for (const [line, row] of frame.entries()) {
      [...row].forEach((letter, column) => {
        if (letter !== "#") return;
        const edge = column === 0 || column === row.length - 1;
        dot(context, x + column, y + line, edge ? P.gullWing : P.gull);
      });
    }
  }
  context.globalAlpha = 1;
}

export const PIRATE: SkyDesign = { paint: paintSeaAndSky, motion: paintSeaMotion, frameMs: 250 };
