import { useGT } from "gt-react";
import { GripIcon } from "lucide-react";
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

import { contextMenuSourceOf } from "../../../contextMenuSource";
import { cn } from "../../../lib/utils";
import { readLocalApi } from "../../../localApi";
import { placeToolbarBlock, resetToolbarLayout } from "../../data/deviceStore";
import {
  type BlockPlacement,
  placementAt,
  placementStyle,
  scaledPlacement,
  type ToolbarBlockId,
} from "../../model/toolbarLayout";
import { ToolbarTooltip } from "./ToolbarParts";

// A press that wanders less than this is a click on the grip, not a drag.
const DRAG_THRESHOLD = 4;
const KEY_STEP_PX = 16;
const KEY_SCALE_STEP = 0.05;
const PLACED_LAYER = 1;
const MOVING_LAYER = 100;

/** Where the block is drawn now, inside the area it can move in. */
function measure(block: HTMLElement) {
  const area = (block.offsetParent ?? block.parentElement)?.getBoundingClientRect();
  const box = block.getBoundingClientRect();
  const scale = block.offsetWidth > 0 ? box.width / block.offsetWidth : 1;
  return {
    left: box.left - (area?.left ?? 0),
    top: box.top - (area?.top ?? 0),
    box: { width: box.width, height: box.height },
    area: { width: area?.width ?? box.width, height: area?.height ?? box.height },
    scale,
  };
}

/**
 * A toolbar block the user can move and resize over the scene. Until it is moved it sits in the
 * toolbar's row; moved, it keeps its place as fractions of the scene, on this device.
 */
export function ToolbarBlock({
  id,
  label,
  placement,
  layer = 0,
  className,
  children,
}: {
  readonly id: ToolbarBlockId;
  readonly label: string;
  readonly placement: BlockPlacement | undefined;
  /** Among moved blocks, the last moved draws on top. */
  readonly layer?: number;
  readonly className?: string | undefined;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const hint = gt`Drag to move, drag the corner to resize. Arrow keys move it, Shift+arrows resize it. Double-click to put it back.`;
  const block = useRef<HTMLDivElement>(null);
  // While a drag runs the placement lives here; it is saved once, when the pointer is released.
  const [dragged, setDragged] = useState<BlockPlacement | null>(null);
  const shown = dragged ?? placement;
  const stopDrag = useRef<(() => void) | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a block unmounted mid-drag drops its window listeners
  useEffect(() => () => stopDrag.current?.(), []);

  const track = (
    event: ReactPointerEvent<HTMLElement>,
    next: (start: ReturnType<typeof measure>, dx: number, dy: number) => BlockPlacement,
  ) => {
    if (event.button !== 0 || !block.current) return;
    event.preventDefault();
    event.stopPropagation();
    const handle = event.currentTarget;
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {}
    const start = measure(block.current);
    const { clientX, clientY } = event;
    let last: BlockPlacement | null = null;
    const onMove = (move: PointerEvent) => {
      const dx = move.clientX - clientX;
      const dy = move.clientY - clientY;
      if (last === null && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      last = next(start, dx, dy);
      setDragged(last);
    };
    const finish = (keep: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      handle.removeEventListener("lostpointercapture", onUp);
      stopDrag.current = null;
      if (keep && last) placeToolbarBlock(id, last);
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

  const move = (event: ReactPointerEvent<HTMLElement>) =>
    track(event, (start, dx, dy) =>
      placementAt(start.left + dx, start.top + dy, start.box, start.area, start.scale),
    );

  const resize = (event: ReactPointerEvent<HTMLElement>) =>
    track(event, (start, dx) =>
      scaledPlacement(
        start.left,
        start.top,
        start.box,
        start.area,
        start.scale,
        (start.scale * (start.box.width + dx)) / start.box.width,
      ),
    );

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const direction = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key];
    if (!direction || !block.current) return;
    event.preventDefault();
    event.stopPropagation();
    const start = measure(block.current);
    const [dx, dy] = direction as [number, number];
    if (!event.shiftKey) {
      placeToolbarBlock(
        id,
        placementAt(
          start.left + dx * KEY_STEP_PX,
          start.top + dy * KEY_STEP_PX,
          start.box,
          start.area,
          start.scale,
        ),
      );
      return;
    }
    // Shift with right or up grows the block, with left or down shrinks it.
    placeToolbarBlock(
      id,
      scaledPlacement(
        start.left,
        start.top,
        start.box,
        start.area,
        start.scale,
        start.scale + (dx - dy) * KEY_SCALE_STEP,
      ),
    );
  };

  const showMenu = async (event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    const picked = await readLocalApi()?.contextMenu.show(
      [
        { id: "block", label: gt`Put back in the toolbar` },
        { id: "all", label: gt`Reset toolbar layout` },
      ],
      { x: event.clientX, y: event.clientY },
      contextMenuSourceOf(event),
    );
    if (picked === "block") placeToolbarBlock(id, null);
    else if (picked === "all") resetToolbarLayout();
  };

  return (
    <div
      ref={block}
      data-toolbar-block={id}
      data-placed={shown ? "" : undefined}
      className={cn("group/block pointer-events-auto relative w-fit", className)}
      style={
        shown
          ? { ...placementStyle(shown), zIndex: dragged ? MOVING_LAYER : PLACED_LAYER + layer }
          : undefined
      }
    >
      {children}
      <ToolbarTooltip
        side="top"
        label={hint}
        render={
          <button
            type="button"
            aria-label={gt`Move ${{ block: label }}`}
            aria-description={hint}
            className="absolute -top-1.5 -left-1.5 z-10 flex size-4 cursor-grab touch-none items-center justify-center rounded-full border bg-background text-muted-foreground opacity-0 shadow-xs outline-none group-hover/block:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:cursor-grabbing [&_svg]:size-2.5"
            onPointerDown={move}
            onKeyDown={onKeyDown}
            onDoubleClick={() => placeToolbarBlock(id, null)}
            onContextMenu={(event) => void showMenu(event)}
          />
        }
      >
        <GripIcon aria-hidden />
      </ToolbarTooltip>
      <div
        aria-hidden="true"
        data-toolbar-block-resize=""
        className="absolute -right-1 -bottom-1 z-10 size-3 cursor-nwse-resize touch-none rounded-br-md border-r-2 border-b-2 border-muted-foreground/60 opacity-0 group-hover/block:opacity-100 pointer-coarse:opacity-100"
        onPointerDown={resize}
      />
    </div>
  );
}
