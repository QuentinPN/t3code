import * as Schema from "effect/Schema";
import { useState } from "react";

import { readLocalStorageValue, writeLocalStorageValue } from "../../hooks/useLocalStorage";
import {
  DEFAULT_CAMERA,
  clampCamera,
  panCamera,
  zoomCamera,
  type Camera,
  type Viewport,
} from "./camera";

const STORAGE_KEY = "t3code:codedesk:cameras";
const CameraSchema = Schema.Struct({ x: Schema.Finite, y: Schema.Finite, zoom: Schema.Finite });
const CamerasSchema = Schema.Record(Schema.String, CameraSchema);
const NO_CAMERAS: Record<string, Camera> = {};

// A press that moves less than this is still a click.
const DRAG_THRESHOLD_PX = 4;
const WHEEL_ZOOM_DIVISOR = 300;
const WHEEL_LINE_PX = 16;
const SAVE_DELAY_MS = 200;

export interface CameraController {
  readonly get: () => Camera;
  readonly subscribe: (listener: () => void) => () => void;
  /**
   * Alt+drag pans, Alt/Ctrl+wheel (a trackpad pinch is Ctrl+wheel) zooms around the pointer and
   * Alt+double-click resets. The camera is saved per key once a gesture settles.
   */
  readonly attach: (element: HTMLElement, viewport: () => Viewport) => () => void;
}

function createCameraController(key: string): CameraController {
  let camera = readLocalStorageValue(STORAGE_KEY, NO_CAMERAS, CamerasSchema)[key] ?? DEFAULT_CAMERA;
  const listeners = new Set<() => void>();

  const set = (next: Camera) => {
    camera = next;
    for (const listener of listeners) listener();
  };
  const save = () =>
    writeLocalStorageValue(
      STORAGE_KEY,
      (all) => ({ ...all, [key]: camera }),
      NO_CAMERAS,
      CamerasSchema,
    );

  return {
    get: () => camera,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    attach(element, viewport) {
      let press: { x: number; y: number; id: number } | null = null;
      let dragging = false;
      let previousCursor = "";
      let saveTimer: number | undefined;

      const anchorOf = (event: MouseEvent) => {
        const box = element.getBoundingClientRect();
        return { x: event.clientX - box.left, y: event.clientY - box.top };
      };
      const endPress = () => {
        press = null;
        dragging = false;
        element.style.cursor = previousCursor;
      };

      const onPointerDown = (event: PointerEvent) => {
        if (!event.altKey || event.button !== 0) return;
        press = { x: event.clientX, y: event.clientY, id: event.pointerId };
        dragging = false;
      };
      const onPointerMove = (event: PointerEvent) => {
        if (!press || event.pointerId !== press.id) return;
        // Released somewhere the element never heard of (over a window, out of the page).
        if ((event.buttons & 1) === 0) {
          endPress();
          return;
        }
        if (!dragging) {
          if (Math.hypot(event.clientX - press.x, event.clientY - press.y) <= DRAG_THRESHOLD_PX) {
            return;
          }
          dragging = true;
          previousCursor = element.style.cursor;
          element.style.cursor = "grabbing";
          element.setPointerCapture(event.pointerId);
        }
        set(panCamera(viewport(), camera, event.clientX - press.x, event.clientY - press.y));
        press = { ...press, x: event.clientX, y: event.clientY };
      };
      const onPointerEnd = (event: PointerEvent) => {
        if (!press || event.pointerId !== press.id) return;
        const wasDragging = dragging;
        endPress();
        if (!wasDragging) return;
        save();
        // The click that ends a drag is not a click on the scene (none comes if released elsewhere).
        const swallow = (click: MouseEvent) => click.stopPropagation();
        window.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
        // On Windows, letting go of Alt alone would move the keyboard to the browser's menu.
        if (event.altKey) {
          window.addEventListener(
            "keyup",
            (keyup) => {
              if (keyup.key === "Alt") keyup.preventDefault();
            },
            { once: true },
          );
        }
      };
      const onWheel = (event: WheelEvent) => {
        if (!event.altKey && !event.ctrlKey) return;
        event.preventDefault();
        const delta = event.deltaY * (event.deltaMode === 1 ? WHEEL_LINE_PX : 1);
        const current = clampCamera(viewport(), camera);
        set(
          zoomCamera(viewport(), current, Math.exp(-delta / WHEEL_ZOOM_DIVISOR), anchorOf(event)),
        );
        window.clearTimeout(saveTimer);
        saveTimer = window.setTimeout(save, SAVE_DELAY_MS);
      };
      const onDoubleClick = (event: MouseEvent) => {
        if (!event.altKey) return;
        event.preventDefault();
        set(DEFAULT_CAMERA);
        save();
      };

      element.addEventListener("pointerdown", onPointerDown);
      element.addEventListener("pointermove", onPointerMove);
      element.addEventListener("pointerup", onPointerEnd);
      element.addEventListener("pointercancel", onPointerEnd);
      element.addEventListener("wheel", onWheel, { passive: false });
      element.addEventListener("dblclick", onDoubleClick);
      return () => {
        element.removeEventListener("pointerdown", onPointerDown);
        element.removeEventListener("pointermove", onPointerMove);
        element.removeEventListener("pointerup", onPointerEnd);
        element.removeEventListener("pointercancel", onPointerEnd);
        element.removeEventListener("wheel", onWheel);
        element.removeEventListener("dblclick", onDoubleClick);
        if (saveTimer !== undefined) {
          window.clearTimeout(saveTimer);
          save();
        }
      };
    },
  };
}

/** The camera for one scene, remembered per `key`; hand it to `Stage`. */
export function useCamera(key: string): CameraController {
  const [current, setCurrent] = useState(() => ({ key, controller: createCameraController(key) }));
  if (current.key === key) return current.controller;
  const next = { key, controller: createCameraController(key) };
  setCurrent(next);
  return next.controller;
}
