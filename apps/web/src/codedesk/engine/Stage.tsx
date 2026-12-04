import { useEffect, useRef } from "react";

import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useStableCallback } from "../../hooks/useStableCallback";
import { observeResize } from "../../lib/observeResize";
import { cn } from "../../lib/utils";
import {
  DEFAULT_CAMERA,
  clampCamera,
  computeView,
  toWorld,
  type Point,
  type Size,
  type Viewport,
} from "./camera";
import { createFrameLoop, type FrameLoop } from "./frameLoop";
import type { CameraController } from "./useCamera";

export interface StageFrame {
  readonly world: Size;
  /** Device pixels per world unit, always a whole number. */
  readonly pixelRatio: number;
  readonly time: number;
  readonly reducedMotion: boolean;
}

export interface StageProps {
  /** Logical size of the scene. The stage fits it in its container at a whole-pixel scale. */
  readonly world: Size;
  /** Draws the scene in world units; the canvas is already cleared and transformed. */
  readonly paint: (ctx: CanvasRenderingContext2D, frame: StageFrame) => void;
  /** Draws behind the scene over the whole canvas, in device pixels, wherever the camera is. */
  readonly backdrop?: (
    ctx: CanvasRenderingContext2D,
    frame: { readonly dpr: number; readonly time: number; readonly reducedMotion: boolean },
  ) => void;
  /**
   * Advances the animation and returns whether the scene still lives: the stage repaints every
   * frame until it returns false. With reduced motion it runs once per wake and never animates.
   */
  readonly step?: (dtMs: number, reducedMotion: boolean, time: number) => boolean;
  readonly camera?: CameraController;
  /** Change it whenever what `paint` or `step` read changes: the stage redraws and resumes animating. */
  readonly invalidateKey?: unknown;
  /** The CSS cursor over a world point; undefined for the default one. */
  readonly cursorAt?: (point: Point) => string | undefined;
  readonly onPointerDown?: (point: Point, event: PointerEvent) => void;
  readonly onPointerMove?: (point: Point, event: PointerEvent) => void;
  readonly onPointerUp?: (point: Point, event: PointerEvent) => void;
  readonly onClick?: (point: Point, event: MouseEvent) => void;
  readonly onContextMenu?: (point: Point, event: MouseEvent) => void;
  readonly onPointerLeave?: () => void;
  readonly label: string;
  readonly className?: string;
}

export function Stage({
  world,
  paint,
  backdrop,
  step,
  camera,
  invalidateKey,
  cursorAt,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onClick,
  onContextMenu,
  onPointerLeave,
  label,
  className,
}: StageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loopRef = useRef<FrameLoop | null>(null);
  const measuredRef = useRef({ width: 0, height: 0, dpr: 1 });
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  const viewport = useStableCallback((): Viewport => {
    const { width, height, dpr } = measuredRef.current;
    return { size: { width, height }, world, dpr };
  });
  const paintScene = useStableCallback((ctx: CanvasRenderingContext2D) => {
    const { dpr } = measuredRef.current;
    const current = viewport();
    const { scale, left, top } = computeView(
      current,
      clampCamera(current, camera?.get() ?? DEFAULT_CAMERA),
    );
    const pixelRatio = scale * dpr;
    const time = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    backdrop?.(ctx, { dpr, time, reducedMotion });
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, left * dpr, top * dpr);
    ctx.imageSmoothingEnabled = false;
    paint(ctx, { world, pixelRatio, time, reducedMotion });
  });
  const advance = useStableCallback(
    (dtMs: number) => (step?.(dtMs, reducedMotion, performance.now()) ?? false) && !reducedMotion,
  );
  const worldPointOf = useStableCallback((event: MouseEvent, canvas: HTMLCanvasElement): Point => {
    const box = canvas.getBoundingClientRect();
    const current = viewport();
    const view = computeView(current, clampCamera(current, camera?.get() ?? DEFAULT_CAMERA));
    return toWorld(view, { x: event.clientX - box.left, y: event.clientY - box.top });
  });
  // Alt is the camera's gesture key, so Alt pointer events are not the scene's.
  const down = useStableCallback((event: PointerEvent, canvas: HTMLCanvasElement) => {
    if (!event.altKey) onPointerDown?.(worldPointOf(event, canvas), event);
  });
  const move = useStableCallback((event: PointerEvent, canvas: HTMLCanvasElement) => {
    if (event.altKey) return;
    const point = worldPointOf(event, canvas);
    canvas.style.cursor = cursorAt?.(point) ?? "";
    onPointerMove?.(point, event);
  });
  const up = useStableCallback((event: PointerEvent, canvas: HTMLCanvasElement) => {
    if (!event.altKey) onPointerUp?.(worldPointOf(event, canvas), event);
  });
  const click = useStableCallback((event: MouseEvent, canvas: HTMLCanvasElement) => {
    if (!event.altKey) onClick?.(worldPointOf(event, canvas), event);
  });
  const contextMenu = useStableCallback((event: MouseEvent, canvas: HTMLCanvasElement) => {
    onContextMenu?.(worldPointOf(event, canvas), event);
  });

  const leave = useStableCallback((canvas: HTMLCanvasElement) => {
    canvas.style.cursor = "";
    onPointerLeave?.();
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Owns the canvas, its observers, the bounded frame loop and the native pointer listeners; everything is released on cleanup.
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!container || !canvas || !ctx) return;

    const loop = createFrameLoop({ step: advance, draw: () => paintScene(ctx) });
    loopRef.current = loop;

    let pixelRatioQuery: MediaQueryList | null = null;
    const watchPixelRatio = (dpr: number) => {
      pixelRatioQuery?.removeEventListener("change", measure);
      pixelRatioQuery = window.matchMedia(`(resolution: ${dpr}dppx)`);
      pixelRatioQuery.addEventListener("change", measure);
    };
    const measure = () => {
      const dpr = window.devicePixelRatio || 1;
      const { clientWidth: width, clientHeight: height } = container;
      const measured = measuredRef.current;
      if (measured.dpr !== dpr || !pixelRatioQuery) watchPixelRatio(dpr);
      if (measured.width === width && measured.height === height && measured.dpr === dpr) return;
      measuredRef.current = { width, height, dpr };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      // Resizing wipes the canvas: repaint now, or the browser can show it blank until the timer.
      paintScene(ctx);
    };
    const stopObservingResize = observeResize(container, measure);
    // A zoomed page or a move to another screen changes the pixel ratio without resizing the
    // container: resize covers the first, the resolution query the second.
    window.addEventListener("resize", measure);
    const visibilityObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) loop.setVisible(entry.isIntersecting);
    });
    visibilityObserver.observe(canvas);
    const unsubscribeCamera = camera?.subscribe(loop.invalidate);
    const detachCamera = camera?.attach(canvas, viewport);

    const onDown = (event: PointerEvent) => down(event, canvas);
    const onMove = (event: PointerEvent) => move(event, canvas);
    const onUp = (event: PointerEvent) => up(event, canvas);
    const onClickEvent = (event: MouseEvent) => click(event, canvas);
    const onContextMenuEvent = (event: MouseEvent) => contextMenu(event, canvas);
    const onLeave = () => leave(canvas);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("click", onClickEvent);
    canvas.addEventListener("contextmenu", onContextMenuEvent);
    canvas.addEventListener("pointerleave", onLeave);

    measure();
    loop.wake();
    return () => {
      loopRef.current = null;
      loop.dispose();
      stopObservingResize();
      window.removeEventListener("resize", measure);
      visibilityObserver.disconnect();
      unsubscribeCamera?.();
      detachCamera?.();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("click", onClickEvent);
      canvas.removeEventListener("contextmenu", onContextMenuEvent);
      canvas.removeEventListener("pointerleave", onLeave);
      pixelRatioQuery?.removeEventListener("change", measure);
    };
  }, [camera, advance, paintScene, viewport, down, move, up, click, contextMenu, leave]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Wakes the external frame loop when what the scene reads changes.
  useEffect(() => {
    loopRef.current?.wake();
  }, [
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- Any change to the key means the scene differs, so the frame loop wakes.
    invalidateKey,
    world.width,
    world.height,
    reducedMotion,
  ]);

  return (
    <div
      ref={containerRef}
      className={cn("relative size-full min-h-0 min-w-0 overflow-hidden", className)}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        className="absolute inset-0 size-full [image-rendering:pixelated]"
      />
    </div>
  );
}
