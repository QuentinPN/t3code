// Derived from OpenSpace src/room/Sky.tsx (MIT, see ../../NOTICE): the sky behind the whole scene,
// the one of the ambiance shown at the hour shown. What does not move is painted once per quarter
// of an hour, ambiance and size; what does over a copy of it, again only when its frame turns.
import type { Festival } from "../../model/festivals.ts";
import { BEACH } from "./beach.ts";
import { CELLAR } from "./cellar.ts";
import { DUNGEON } from "./dungeon.ts";
import { paintSkyFestival, skyIsBusy } from "./festival.ts";
import { FOREST } from "./forest.ts";
import { skyLightAt, type SkyDesign, type SkyLight } from "./kit.ts";
import { OFFICE_SKY } from "./office.ts";
import { PIRATE } from "./pirate.ts";
import { SPACE } from "./space.ts";
import { TOKYO } from "./tokyo.ts";

/** The ambiances with a sky of their own; the others (office, atelier, café) show the offices'. */
const SKIES: Readonly<Record<string, SkyDesign>> = {
  beach: BEACH,
  cellar: CELLAR,
  dungeon: DUNGEON,
  forest: FOREST,
  pirate: PIRATE,
  space: SPACE,
  tokyo: TOKYO,
};
const skyOf = (ambiance: string) => SKIES[ambiance] ?? OFFICE_SKY;

/** CSS pixels per sky pixel, so the sky stays pixel art at every size. */
const SKY_PIXEL = 3;
/** Clouds move at most a sky pixel a second: no sky needs its motion painted more often. */
const CLOUD_MS = 1000;
const FESTIVAL_FRAME_MS = 100;
const STATIC_LAYERS_KEPT = 4;

export interface SkyScene {
  readonly ambiance: string;
  /** The time shown, in ms since the epoch. */
  readonly shownAt: number;
  readonly festival: Festival | null;
}

/** The light of the quarter of an hour `shownAt` is in: the static layer changes no more often. */
function quarterOf(shownAt: number) {
  const date = new Date(shownAt);
  return Math.floor(date.getHours() * 4 + date.getMinutes() / 15) / 4;
}

const festivalShows = (festival: Festival | null, light: SkyLight) =>
  festival === "christmas" || (skyIsBusy(festival) && light.stars > 0.3);

/** Whether the sky moves at all: the frame loop only keeps ticking for it when it does. */
export function skyMoves({ ambiance, shownAt, festival }: SkyScene): boolean {
  const light = skyLightAt(quarterOf(shownAt));
  return festivalShows(festival, light) || (skyOf(ambiance).moves?.(light) ?? true);
}

function layer(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  return context ? { canvas, context } : null;
}

type Layer = NonNullable<ReturnType<typeof layer>>;
const staticLayers = new Map<string, Layer>();
/** The still layer with the motion over it: the one layer each frame scales onto the canvas. */
let frameLayer: (Layer & { key: string }) | null = null;

function staticLayer(key: string, width: number, height: number, paint: (into: Layer) => void) {
  const kept = staticLayers.get(key);
  if (kept) return kept;
  const made = layer(width, height);
  if (!made) return null;
  paint(made);
  staticLayers.set(key, made);
  const oldest = staticLayers.keys().next().value;
  if (staticLayers.size > STATIC_LAYERS_KEPT && oldest !== undefined) staticLayers.delete(oldest);
  return made;
}

/** Paints the sky over the whole canvas, in device pixels; `seconds` is 0 under reduced motion. */
export function paintSkyBackdrop(
  context: CanvasRenderingContext2D,
  { ambiance, shownAt, festival }: SkyScene,
  dpr: number,
  seconds: number,
) {
  const scale = SKY_PIXEL * dpr;
  const width = Math.ceil(context.canvas.width / scale);
  const height = Math.ceil(context.canvas.height / scale);
  if (width === 0 || height === 0) return;
  const quarter = quarterOf(shownAt);
  const light = skyLightAt(quarter);
  const design = skyOf(ambiance);
  const key = `${ambiance}:${width}x${height}@${quarter}`;
  const still = staticLayer(key, width, height, ({ context: into }) =>
    design.paint(into, width, height, light),
  );
  if (!still) return;
  const festive = festivalShows(festival, light);
  const ownMs = design.frameMs ?? CLOUD_MS;
  const frameMs = festive ? Math.min(FESTIVAL_FRAME_MS, ownMs) : ownMs;
  const beat = Math.floor((seconds * 1000) / frameMs);
  const frameKey = `${key}|${festive ? festival : ""}|${beat}`;
  if (frameLayer?.key !== frameKey) {
    const made =
      frameLayer?.canvas.width === width && frameLayer.canvas.height === height
        ? frameLayer
        : layer(width, height);
    if (!made) return;
    made.context.clearRect(0, 0, width, height);
    made.context.drawImage(still.canvas, 0, 0);
    const at = (beat * frameMs) / 1000;
    if (design.moves?.(light) ?? true) design.motion(made.context, width, height, at, light);
    if (festive) paintSkyFestival(made.context, width, height, festival, light, at);
    frameLayer = { ...made, key: frameKey };
  }
  context.imageSmoothingEnabled = false;
  context.drawImage(frameLayer.canvas, 0, 0, width * scale, height * scale);
}
