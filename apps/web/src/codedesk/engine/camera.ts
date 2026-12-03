export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** `x` and `y` pan the world in CSS pixels from where it is centered; `zoom` multiplies the fit-to-container scale. */
export interface Camera {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

/** What the camera looks through: the canvas in CSS pixels, the logical world drawn in it, and the screen density. */
export interface Viewport {
  readonly size: Size;
  readonly world: Size;
  readonly dpr: number;
}

/** Where the world lands on screen: `scale` CSS pixels per world unit, `left`/`top` the CSS position of its origin. */
export interface View {
  readonly scale: number;
  readonly left: number;
  readonly top: number;
}

export const DEFAULT_CAMERA: Camera = { x: 0, y: 0, zoom: 1 };
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 4;
const MAX_PIXEL_RATIO = 8;
// A panned world always leaves this much of itself inside the canvas, so it cannot be lost off-screen.
const VISIBLE_MARGIN = 64;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * The world fitted in the canvas, then zoomed. The scale is a whole number of device pixels per world
 * unit and the origin sits on a device pixel, so pixel art stays crisp at every zoom.
 */
export function computeView({ size, world, dpr }: Viewport, camera: Camera): View {
  const fit = Math.min(size.width / world.width, size.height / world.height);
  const deviceScale = clamp(Math.round(fit * camera.zoom * dpr), 1, MAX_PIXEL_RATIO);
  const scale = deviceScale / dpr;
  const snap = (cssPixels: number) => Math.round(cssPixels * dpr) / dpr;
  return {
    scale,
    left: snap((size.width - world.width * scale) / 2 + camera.x),
    top: snap((size.height - world.height * scale) / 2 + camera.y),
  };
}

export function toWorld(view: View, screen: Point): Point {
  return { x: (screen.x - view.left) / view.scale, y: (screen.y - view.top) / view.scale };
}

export function toScreen(view: View, world: Point): Point {
  return { x: view.left + world.x * view.scale, y: view.top + world.y * view.scale };
}

function clampAxis(pan: number, canvas: number, world: number): number {
  const margin = Math.min(VISIBLE_MARGIN, world / 2, canvas / 2);
  const centered = (canvas - world) / 2;
  return clamp(pan, margin - world - centered, canvas - margin - centered);
}

export function clampCamera(viewport: Viewport, camera: Camera): Camera {
  const zoom = clamp(camera.zoom, MIN_ZOOM, MAX_ZOOM);
  const { scale } = computeView(viewport, { ...camera, zoom });
  return {
    zoom,
    x: clampAxis(camera.x, viewport.size.width, viewport.world.width * scale),
    y: clampAxis(camera.y, viewport.size.height, viewport.world.height * scale),
  };
}

export function panCamera(viewport: Viewport, camera: Camera, dx: number, dy: number): Camera {
  return clampCamera(viewport, { ...camera, x: camera.x + dx, y: camera.y + dy });
}

/** Zooms by `factor` while the world point under `anchor` (canvas CSS pixels) stays under it. */
export function zoomCamera(
  viewport: Viewport,
  camera: Camera,
  factor: number,
  anchor: Point,
): Camera {
  const zoom = clamp(camera.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  const held = toWorld(computeView(viewport, camera), anchor);
  const { scale } = computeView(viewport, { ...camera, zoom });
  const { size, world } = viewport;
  return clampCamera(viewport, {
    zoom,
    x: anchor.x - held.x * scale - (size.width - world.width * scale) / 2,
    y: anchor.y - held.y * scale - (size.height - world.height * scale) / 2,
  });
}
