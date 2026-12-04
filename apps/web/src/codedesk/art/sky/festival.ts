// Derived from OpenSpace src/room/sky.ts (MIT, see ../../NOTICE): the festival's sky over every
// ambiance's. Snow falling at Christmas, fireworks on the nights of the new year and of Bastille Day.
import type { Festival } from "../../model/festivals.ts";
import { FESTIVE_PALETTE as F } from "../palettes/festive.ts";
import { pick, type Context, type SkyLight } from "./kit.ts";

/** Whether a festival moves in the sky: it then needs more frames than the clouds alone. */
export const skyIsBusy = (festival: Festival | null) =>
  festival === "christmas" || festival === "newYear" || festival === "bastille";

export function paintSkyFestival(
  context: Context,
  width: number,
  height: number,
  festival: Festival | null,
  light: SkyLight,
  seconds: number,
) {
  if (festival === "christmas") paintSnow(context, width, height, seconds);
  if ((festival === "newYear" || festival === "bastille") && light.stars > 0.3) {
    paintFireworks(context, width, height, seconds, Math.min(1, light.stars));
  }
}

function paintSnow(context: Context, width: number, height: number, seconds: number) {
  const count = Math.round((width * height) / 450);
  context.fillStyle = F.snow;
  for (let index = 0; index < count; index++) {
    const speed = 5 + pick(`snow-v${index}`, 9);
    const size = pick(`snow-s${index}`, 3) === 0 ? 2 : 1;
    const y = Math.round((pick(`snow-y${index}`, height) + seconds * speed) % (height + 4)) - 2;
    const x = Math.round(pick(`snow-x${index}`, width) + Math.sin(seconds * 0.7 + index) * 3);
    context.globalAlpha = size === 2 ? 0.95 : 0.7;
    context.fillRect(x, y, size, size);
  }
  context.globalAlpha = 1;
}

const BURST_TRAIL = [
  [1, 1, 2],
  [0.82, 0.55, 1],
  [0.66, 0.3, 1],
] as const;

function paintFireworks(
  context: Context,
  width: number,
  height: number,
  seconds: number,
  night: number,
) {
  const bursts = Math.max(3, Math.round(width / 80));
  for (let index = 0; index < bursts; index++) {
    const period = 2.2 + (index % 4) * 0.35;
    const clock = seconds + index * 0.9;
    const round = Math.floor(clock / period);
    const t = (clock % period) / period;
    const key = `burst${index}:${round}`;
    const x = Math.round(width * (0.05 + pick(`${key}x`, 90) / 100));
    const y = Math.round(height * (0.1 + pick(`${key}y`, 40) / 100));
    const colour = F.bulbs[pick(`${key}c`, F.bulbs.length)] ?? F.flame;
    if (t < 0.3) {
      // The rocket climbing, with a short trail.
      const climb = Math.round(y + (height - y) * (1 - t / 0.3));
      context.globalAlpha = night;
      context.fillStyle = F.flame;
      context.fillRect(x, climb, 1, 2);
      context.globalAlpha = night * 0.4;
      context.fillRect(x, climb + 3, 1, 2);
      continue;
    }
    // The burst: each ray a spark and the trail behind it, falling a little as it fades.
    const spread = Math.sqrt((t - 0.3) / 0.7);
    const radius = 18 + pick(`${key}r`, 14);
    const fade = 1 - (t - 0.3) / 0.7;
    for (let ray = 0; ray < 20; ray++) {
      const angle = (ray / 20) * Math.PI * 2;
      context.fillStyle = ray % 3 ? colour : F.white;
      for (const [share, alpha, size] of BURST_TRAIL) {
        context.globalAlpha = night * fade * alpha;
        const reach = spread * radius * share;
        context.fillRect(
          Math.round(x + Math.cos(angle) * reach),
          Math.round(y + Math.sin(angle) * reach * 0.85 + spread * spread * 8),
          size,
          size,
        );
      }
    }
  }
  context.globalAlpha = 1;
}
