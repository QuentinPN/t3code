import "./threadWindow.css";

import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { XIcon } from "lucide-react";
import {
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { ThreadRouteView } from "../../components/ThreadRouteView";
import { Button } from "../../components/ui/button";
import type { ThreadRouteTarget } from "../../threadRoutes";
import { useThreadWindowRect } from "../data/deviceStore";
import {
  defaultWindowRect,
  fromFractions,
  moveWindowRect,
  type PixelRect,
  type ResizeEdge,
  resizeWindowRect,
  type Size,
  toFractions,
} from "../model/threadWindow";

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

/** The open thread, in a glass window the user moves and resizes over the scene. */
export function CodeDeskThreadWindow({
  target,
  background,
  scene,
}: {
  target: ThreadRouteTarget;
  background: boolean;
  scene: Size;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const [saved, setSaved] = useThreadWindowRect();
  // While a drag runs the rect lives here; it is saved once, when the pointer is released.
  const [dragged, setDragged] = useState<PixelRect | null>(null);
  const rect = dragged ?? (saved ? fromFractions(saved, scene) : defaultWindowRect(scene));
  const close = () => void navigate({ to: "/" });
  const stopDrag = useRef<(() => void) | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a window closed mid-drag drops its window listeners
  useEffect(() => () => stopDrag.current?.(), []);

  const track = (
    event: ReactPointerEvent,
    next: (start: PixelRect, dx: number, dy: number) => PixelRect,
  ) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    // Capture keeps the drag ours over iframes in the thread; a pointer that is not active has none.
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
      last = next(start, dx, dy);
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
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const origin = event.target as Element;
    if (origin.closest(OWNS_ESCAPE) || origin.closest("[role='dialog']") !== event.currentTarget) {
      return;
    }
    event.preventDefault();
    close();
  };

  return (
    <section
      role="dialog"
      aria-label={gt`Thread`}
      data-codedesk-window={target.kind === "draft" ? "draft" : "thread"}
      onKeyDown={onKeyDown}
      className="dark absolute z-20 flex flex-col overflow-hidden"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    >
      <div className="relative flex h-7 shrink-0 items-center justify-center">
        <button
          type="button"
          aria-label={gt`Move thread window`}
          data-codedesk-window-grip=""
          className="h-full w-full cursor-grab touch-none active:cursor-grabbing focus-visible:outline-hidden"
          onPointerDown={(event) =>
            track(event, (start, dx, dy) => moveWindowRect(start, dx, dy, scene))
          }
          onDoubleClick={() => setSaved(null)}
        />
        {/* The thread header keeps its panel buttons top-right, so close sits left. */}
        <Button
          size="icon-xs"
          variant="ghost"
          className="absolute top-1 left-2"
          aria-label={gt`Close thread`}
          onClick={close}
        >
          <XIcon />
        </Button>
      </div>
      {/* ThreadRouteView sizes itself to the viewport; inside the window it fills what is left. */}
      <div className="flex min-h-0 flex-1 *:data-[slot=sidebar-inset]:h-full">
        <ThreadRouteView target={target} background={background} />
      </div>
      {RESIZE_HANDLES.map(({ edge, className }) => (
        <div
          key={edge}
          aria-hidden="true"
          className={`absolute z-10 touch-none ${className}`}
          onPointerDown={(event) =>
            track(event, (start, dx, dy) => resizeWindowRect(start, edge, dx, dy, scene))
          }
        />
      ))}
    </section>
  );
}
