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

const WINDOW_MIN: Size = { width: 420, height: 360 };
const WINDOW_DEFAULT: Size = { width: 440, height: 420 };
const WINDOW_MARGIN = 24;

const between = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function clampWindowRect(rect: PixelRect, scene: Size): PixelRect {
  const width = between(rect.width, Math.min(WINDOW_MIN.width, scene.width), scene.width);
  const height = between(rect.height, Math.min(WINDOW_MIN.height, scene.height), scene.height);
  return {
    x: between(rect.x, 0, scene.width - width),
    y: between(rect.y, 0, scene.height - height),
    width,
    height,
  };
}

export function defaultWindowRect(scene: Size): PixelRect {
  const { width, height } = WINDOW_DEFAULT;
  return clampWindowRect(
    { x: scene.width - width - WINDOW_MARGIN, y: (scene.height - height) / 2, width, height },
    scene,
  );
}

export function moveWindowRect(start: PixelRect, dx: number, dy: number, scene: Size): PixelRect {
  return clampWindowRect({ ...start, x: start.x + dx, y: start.y + dy }, scene);
}

export function resizeWindowRect(
  start: PixelRect,
  edge: ResizeEdge,
  dx: number,
  dy: number,
  scene: Size,
): PixelRect {
  let { x, y, width, height } = start;
  const right = start.x + start.width;
  const bottom = start.y + start.height;
  if (edge.includes("e")) width = between(start.width + dx, WINDOW_MIN.width, scene.width - x);
  if (edge.includes("s")) height = between(start.height + dy, WINDOW_MIN.height, scene.height - y);
  if (edge.includes("w")) {
    width = between(start.width - dx, WINDOW_MIN.width, right);
    x = right - width;
  }
  if (edge.includes("n")) {
    height = between(start.height - dy, WINDOW_MIN.height, bottom);
    y = bottom - height;
  }
  return clampWindowRect({ x, y, width, height }, scene);
}

export function toFractions(rect: PixelRect, scene: Size): FractionRect {
  return {
    x: rect.x / scene.width,
    y: rect.y / scene.height,
    width: rect.width / scene.width,
    height: rect.height / scene.height,
  };
}

export function fromFractions(rect: FractionRect, scene: Size): PixelRect {
  return clampWindowRect(
    {
      x: rect.x * scene.width,
      y: rect.y * scene.height,
      width: rect.width * scene.width,
      height: rect.height * scene.height,
    },
    scene,
  );
}
