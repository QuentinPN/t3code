import { snapToGrid } from "./magneticGrid";

export type Size = { readonly width: number; readonly height: number };
export type PixelRect = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};
/** A rect as fractions of the scene, so it keeps its place when the scene is resized. */
export type FractionRect = PixelRect;
export type ResizeEdge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** A floating window's smallest size and where it opens in a scene. */
export type WindowSpec = {
  readonly min: Size;
  readonly place: (scene: Size) => PixelRect;
};

const MARGIN = 24;
const THREAD_SIZE: Size = { width: 440, height: 420 };

/** The thread opens on the right of the scene, vertically centered. */
export const THREAD_WINDOW: WindowSpec = {
  min: { width: 420, height: 360 },
  place: (scene) => ({
    ...THREAD_SIZE,
    x: scene.width - THREAD_SIZE.width - MARGIN,
    y: (scene.height - THREAD_SIZE.height) / 2,
  }),
};

const SIDEBAR_MARGIN = 12;
// Clears the scene's toolbar, which runs along its top.
const SIDEBAR_TOP = 60;

/** The thread list opens along the scene's left edge, below its toolbar, as if docked. */
export const SIDEBAR_WINDOW: WindowSpec = {
  min: { width: 240, height: 320 },
  place: (scene) => ({
    x: SIDEBAR_MARGIN,
    y: SIDEBAR_TOP,
    width: 300,
    height: scene.height - SIDEBAR_TOP - SIDEBAR_MARGIN,
  }),
};

const between = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function clampWindowRect(spec: WindowSpec, rect: PixelRect, scene: Size): PixelRect {
  const width = between(rect.width, Math.min(spec.min.width, scene.width), scene.width);
  const height = between(rect.height, Math.min(spec.min.height, scene.height), scene.height);
  return {
    x: between(rect.x, 0, scene.width - width),
    y: between(rect.y, 0, scene.height - height),
    width,
    height,
  };
}

export function defaultWindowRect(spec: WindowSpec, scene: Size): PixelRect {
  return clampWindowRect(spec, spec.place(scene), scene);
}

export function moveWindowRect(
  spec: WindowSpec,
  start: PixelRect,
  dx: number,
  dy: number,
  scene: Size,
): PixelRect {
  return clampWindowRect(spec, { ...start, x: start.x + dx, y: start.y + dy }, scene);
}

export function resizeWindowRect(
  spec: WindowSpec,
  start: PixelRect,
  edge: ResizeEdge,
  dx: number,
  dy: number,
  scene: Size,
): PixelRect {
  const { min } = spec;
  let { x, y, width, height } = start;
  const right = start.x + start.width;
  const bottom = start.y + start.height;
  if (edge.includes("e")) width = between(start.width + dx, min.width, scene.width - x);
  if (edge.includes("s")) height = between(start.height + dy, min.height, scene.height - y);
  if (edge.includes("w")) {
    width = between(start.width - dx, min.width, right);
    x = right - width;
  }
  if (edge.includes("n")) {
    height = between(start.height - dy, min.height, bottom);
    y = bottom - height;
  }
  return clampWindowRect(spec, { x, y, width, height }, scene);
}

export function toFractions(rect: PixelRect, scene: Size): FractionRect {
  return {
    x: rect.x / scene.width,
    y: rect.y / scene.height,
    width: rect.width / scene.width,
    height: rect.height / scene.height,
  };
}

export function fromFractions(spec: WindowSpec, rect: FractionRect, scene: Size): PixelRect {
  return clampWindowRect(
    spec,
    {
      x: rect.x * scene.width,
      y: rect.y * scene.height,
      width: rect.width * scene.width,
      height: rect.height * scene.height,
    },
    scene,
  );
}

/**
 * `rect` with the edges a drag moves on the grid: its corner for a move, the dragged edges for a
 * resize. The scene's edges stay reachable, as the rect is kept in the scene after.
 */
export function snapWindowRect(
  spec: WindowSpec,
  rect: PixelRect,
  drag: ResizeEdge | "move",
  scene: Size,
): PixelRect {
  if (drag === "move") {
    return clampWindowRect(spec, { ...rect, x: snapToGrid(rect.x), y: snapToGrid(rect.y) }, scene);
  }
  const { min } = spec;
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  let { x, y, width, height } = rect;
  if (drag.includes("e")) width = Math.max(snapToGrid(right) - x, min.width);
  if (drag.includes("s")) height = Math.max(snapToGrid(bottom) - y, min.height);
  if (drag.includes("w")) {
    x = Math.min(snapToGrid(x), right - min.width);
    width = right - x;
  }
  if (drag.includes("n")) {
    y = Math.min(snapToGrid(y), bottom - min.height);
    height = bottom - y;
  }
  return clampWindowRect(spec, { x, y, width, height }, scene);
}
