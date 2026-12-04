import "./floatingWindow.css";

import { XIcon } from "lucide-react";
import {
  type ComponentProps,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import type { SavedWindowRect } from "../data/deviceStore";
import {
  defaultWindowRect,
  fromFractions,
  moveWindowRect,
  type PixelRect,
  type ResizeEdge,
  resizeWindowRect,
  type Size,
  snapWindowRect,
  toFractions,
  type WindowSpec,
} from "../model/floatingWindow";
import { nearestFreePlace, overlaps, overlapsAny } from "../model/magneticGrid";
import { readMagneticLayout } from "./magneticLayout";

const RESIZE_HANDLES: ReadonlyArray<{ edge: ResizeEdge; className: string }> = [
  { edge: "n", className: "inset-x-4 top-0 h-1 cursor-ns-resize" },
  { edge: "s", className: "inset-x-4 bottom-0 h-2 cursor-ns-resize" },
  { edge: "e", className: "top-7 right-0 bottom-4 w-2 cursor-ew-resize" },
  { edge: "w", className: "top-7 bottom-4 left-0 w-2 cursor-ew-resize" },
  { edge: "ne", className: "top-0 right-0 size-3 cursor-nesw-resize" },
  { edge: "nw", className: "top-0 left-0 size-3 cursor-nwse-resize" },
  { edge: "se", className: "right-0 bottom-0 size-4 cursor-nwse-resize" },
  { edge: "sw", className: "bottom-0 left-0 size-4 cursor-nesw-resize" },
];

// A press that wanders less than this is a click on the grip, not a drag.
const DRAG_THRESHOLD = 4;

// Escape there belongs to the composer, a field or an open menu, not to the window.
const OWNS_ESCAPE =
  "[data-chat-composer-stack], input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='menu'], [role='listbox']";

/** A glass window the user moves and resizes over the CodeDesk scene. */
export function CodeDeskFloatingWindow({
  kind,
  spec,
  scene,
  savedRect: [saved, setSaved],
  front,
  moveLabel,
  closeLabel,
  closeSide,
  onClose,
  onEscape,
  children,
  ...section
}: {
  /** Its `data-codedesk-window`, which floatingWindow.css styles. */
  kind: string;
  spec: WindowSpec;
  scene: Size;
  savedRect: SavedWindowRect;
  /** Over the other windows of the scene. */
  front: boolean;
  moveLabel: string;
  closeLabel: string;
  closeSide: "start" | "end";
  onClose: () => void;
  onEscape?: () => void;
  children: ReactNode;
} & Omit<ComponentProps<"section">, "children" | "className" | "style" | "onKeyDown">) {
  // While a drag runs the rect lives here; it is saved once, when the pointer is released.
  const [dragged, setDragged] = useState<PixelRect | null>(null);
  const rect =
    dragged ?? (saved ? fromFractions(spec, saved, scene) : defaultWindowRect(spec, scene));
  const stopDrag = useRef<(() => void) | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a window closed mid-drag drops its window listeners
  useEffect(() => () => stopDrag.current?.(), []);

  // A drag snaps the window to the grid and never lets it onto another window or toolbar block:
  // a move slides it to the nearest free place, a resize stops at its neighbors.
  const track = (event: ReactPointerEvent, drag: ResizeEdge | "move") => {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const frame = handle.closest("[data-codedesk-window]");
    const space = frame instanceof HTMLElement ? frame.offsetParent : null;
    const { obstacles } = frame && space ? readMagneticLayout(frame, space) : { obstacles: [] };
    const scenery = { x: 0, y: 0, ...scene };
    const next = (start: PixelRect, dx: number, dy: number) => {
      const shaped =
        drag === "move"
          ? moveWindowRect(spec, start, dx, dy, scene)
          : resizeWindowRect(spec, start, drag, dx, dy, scene);
      const snapped = snapWindowRect(spec, shaped, drag, scene);
      if (drag === "move") return nearestFreePlace(snapped, obstacles, scenery);
      // A window already over a neighbor can still be resized off it.
      const clear = obstacles.filter((other) => !overlaps(start, other));
      return overlapsAny(snapped, clear) ? null : snapped;
    };
    // Capture keeps the drag ours over iframes in the window; a pointer that is not active has none.
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {}
    const start = rect;
    const { clientX, clientY } = event;
    let last = start;
    let moved = false;
    const onMove = (move: PointerEvent) => {
      const dx = move.clientX - clientX;
      const dy = move.clientY - clientY;
      if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      moved = true;
      const free = next(start, dx, dy);
      if (!free) return;
      last = free;
      setDragged(last);
    };
    const finish = (keep: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      handle.removeEventListener("lostpointercapture", onUp);
      stopDrag.current = null;
      if (keep && last !== start) setSaved(toFractions(last, scene));
      setDragged(null);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    handle.addEventListener("lostpointercapture", onUp);
    stopDrag.current = onCancel;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!onEscape || event.key !== "Escape" || event.defaultPrevented) return;
    const origin = event.target as Element;
    // React bubbles keys from dialogs portaled out of the window; those are not the window's.
    if (
      origin.closest(OWNS_ESCAPE) ||
      origin.closest("[role='dialog'], [data-codedesk-window]") !== event.currentTarget
    ) {
      return;
    }
    event.preventDefault();
    onEscape();
  };

  return (
    <section
      {...section}
      data-codedesk-window={kind}
      data-codedesk-obstacle=""
      onKeyDown={onKeyDown}
      className={cn("dark absolute flex flex-col overflow-hidden", front ? "z-21" : "z-20")}
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    >
      <div className="relative flex h-7 shrink-0 items-center justify-center">
        <button
          type="button"
          aria-label={moveLabel}
          data-codedesk-window-grip=""
          className="h-full w-full cursor-grab touch-none active:cursor-grabbing focus-visible:outline-hidden"
          onPointerDown={(event) => track(event, "move")}
          onDoubleClick={() => setSaved(null)}
        />
        <Button
          size="icon-xs"
          variant="ghost"
          className={cn("absolute top-1", closeSide === "start" ? "left-2" : "right-2")}
          aria-label={closeLabel}
          onClick={onClose}
        >
          <XIcon />
        </Button>
      </div>
      {children}
      {RESIZE_HANDLES.map(({ edge, className }) => (
        <div
          key={edge}
          aria-hidden="true"
          className={`absolute z-10 touch-none ${className}`}
          onPointerDown={(event) => track(event, edge)}
        />
      ))}
    </section>
  );
}
