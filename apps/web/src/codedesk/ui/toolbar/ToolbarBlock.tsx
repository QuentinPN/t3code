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
import { nearestFreePlace, overlaps, overlapsAny, snapToGrid } from "../../model/magneticGrid";
import {
  type BlockPlacement,
  placementAt,
  placementStyle,
  scaledPlacement,
  type ToolbarBlockId,
} from "../../model/toolbarLayout";
import { readMagneticLayout } from "../magneticLayout";
import { ToolbarTooltip } from "./ToolbarParts";

// A press that wanders less than this is a click on the grip, not a drag.
const DRAG_THRESHOLD = 4;
const KEY_STEP_PX = 16;
const KEY_SCALE_STEP = 0.05;
const PLACED_LAYER = 1;
const MOVING_LAYER = 100;

const between = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * Where the block is drawn now, inside the area it can move in, with what it must keep clear of
 * and where the magnetic grid starts, in the area's coordinates.
 */
function measure(block: HTMLElement) {
  const space = block.offsetParent ?? block.parentElement;
  const area = space?.getBoundingClientRect();
  const box = block.getBoundingClientRect();
  const scale = block.offsetWidth > 0 ? box.width / block.offsetWidth : 1;
  const left = box.left - (area?.left ?? 0);
  const top = box.top - (area?.top ?? 0);
  return {
    left,
    top,
    box: { width: box.width, height: box.height },
    area: { width: area?.width ?? box.width, height: area?.height ?? box.height },
    scale,
    ...(space ? readMagneticLayout(block, space) : { obstacles: [], gridOrigin: { x: 0, y: 0 } }),
  };
}
type Measured = ReturnType<typeof measure>;

/** The block moved by dx and dy onto the grid, or the nearest free place to it; null if none. */
function movedPlacement(start: Measured, dx: number, dy: number): BlockPlacement | null {
  const { box, area, gridOrigin } = start;
  const free = nearestFreePlace(
    {
      x: between(snapToGrid(start.left + dx, gridOrigin.x), 0, area.width - box.width),
      y: between(snapToGrid(start.top + dy, gridOrigin.y), 0, area.height - box.height),
      ...box,
    },
    start.obstacles,
    { x: 0, y: 0, ...area },
  );
  return free && placementAt(free.x, free.y, box, area, start.scale);
}

/** The block scaled to `to` with its corner kept, or null if that puts it on a neighbor. */
function scaledFree(start: Measured, to: number): BlockPlacement | null {
  const { left, top, box, area, scale } = start;
  const placement = scaledPlacement(left, top, box, area, scale, to);
  const ratio = placement.scale / scale;
  const drawn = { x: left, y: top, width: box.width * ratio, height: box.height * ratio };
  // A block already over a neighbor can still be shrunk off it.
  const clear = start.obstacles.filter((other) => !overlaps({ x: left, y: top, ...box }, other));
  return overlapsAny(drawn, clear) ? null : placement;
}

/** The block scaled so its right edge lands on the grid line nearest `right`. */
const scaledToGrid = (start: Measured, right: number) =>
  scaledFree(
    start,
    (start.scale * (snapToGrid(right, start.gridOrigin.x) - start.left)) / start.box.width,
  );

/**
 * The narrowest the block's content lets it be when stretched, in CSS pixels before the scale.
 * Measured by laying it out once at its min-content width.
 */
function narrowest(block: HTMLElement) {
  const { width } = block.style;
  const stretched = block.hasAttribute("data-stretched");
  block.setAttribute("data-stretched", "");
  block.style.width = "min-content";
  const narrow = block.offsetWidth;
  block.style.width = width;
  if (!stretched) block.removeAttribute("data-stretched");
  return narrow;
}

/**
 * The block stretched so its right edge lands on the grid line nearest `right`, no narrower than
 * `narrow`, or null if that puts it on a neighbor.
 */
function stretchedToGrid(start: Measured, narrow: number, right: number): BlockPlacement | null {
  const { left, top, box, area, scale } = start;
  const width = between(
    snapToGrid(right, start.gridOrigin.x) - left,
    narrow * scale,
    Math.max(narrow * scale, area.width - left),
  );
  // A block already over a neighbor can still be narrowed off it.
  const clear = start.obstacles.filter((other) => !overlaps({ x: left, y: top, ...box }, other));
  if (overlapsAny({ x: left, y: top, width, height: box.height }, clear)) return null;
  const drawn = { width, height: box.height };
  return { ...placementAt(left, top, drawn, area, scale), width: width / scale };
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
  stretchable = false,
  className,
  children,
}: {
  readonly id: ToolbarBlockId;
  readonly label: string;
  readonly placement: BlockPlacement | undefined;
  /** Among moved blocks, the last moved draws on top. */
  readonly layer?: number;
  /** Whether its right edge widens it, for a block whose content can use the room. */
  readonly stretchable?: boolean;
  readonly className?: string | undefined;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const hint = stretchable
    ? gt`Drag to move, drag the corner to resize, drag the right edge to widen. Arrow keys move it, Shift+arrows resize it, Alt+arrows widen it. Double-click to put it back.`
    : gt`Drag to move, drag the corner to resize. Arrow keys move it, Shift+arrows resize it. Double-click to put it back.`;
  const block = useRef<HTMLDivElement>(null);
  // While a drag runs the placement lives here; it is saved once, when the pointer is released.
  const [dragged, setDragged] = useState<BlockPlacement | null>(null);
  const shown = dragged ?? placement;
  const stopDrag = useRef<(() => void) | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a block unmounted mid-drag drops its window listeners
  useEffect(() => () => stopDrag.current?.(), []);

  const track = (
    event: ReactPointerEvent<HTMLElement>,
    next: (start: Measured, dx: number, dy: number) => BlockPlacement | null,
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
      const placed = next(start, dx, dy);
      if (!placed) return;
      last = placed;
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

  // Moving or zooming a stretched block keeps its width.
  const keepWidth = (moved: BlockPlacement | null) =>
    moved && placement?.width !== undefined ? { ...moved, width: placement.width } : moved;

  const move = (event: ReactPointerEvent<HTMLElement>) =>
    track(event, (start, dx, dy) => keepWidth(movedPlacement(start, dx, dy)));

  const resize = (event: ReactPointerEvent<HTMLElement>) =>
    track(event, (start, dx) => keepWidth(scaledToGrid(start, start.left + start.box.width + dx)));

  const stretch = (event: ReactPointerEvent<HTMLElement>) => {
    const narrow = block.current ? narrowest(block.current) : 0;
    track(event, (start, dx) => stretchedToGrid(start, narrow, start.left + start.box.width + dx));
  };

  // Back at its natural width, the block keeps its left edge where it is.
  const unstretch = () => {
    const element = block.current;
    if (!element || !placement || placement.width === undefined) return;
    const { left, top, area, scale } = measure(element);
    element.style.width = "";
    element.removeAttribute("data-stretched");
    const natural = { width: element.offsetWidth * scale, height: element.offsetHeight * scale };
    placeToolbarBlock(id, placementAt(left, top, natural, area, scale));
  };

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
    if (event.altKey) {
      if (!stretchable || dx === 0) return;
      const stretched = stretchedToGrid(
        start,
        narrowest(block.current),
        start.left + start.box.width + dx * KEY_STEP_PX,
      );
      if (stretched) placeToolbarBlock(id, stretched);
      return;
    }
    if (!event.shiftKey) {
      const moved = keepWidth(movedPlacement(start, dx * KEY_STEP_PX, dy * KEY_STEP_PX));
      if (moved) placeToolbarBlock(id, moved);
      return;
    }
    // Shift with right or up grows the block, with left or down shrinks it.
    const scaled = keepWidth(scaledFree(start, start.scale + (dx - dy) * KEY_SCALE_STEP));
    if (scaled) placeToolbarBlock(id, scaled);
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
      data-codedesk-obstacle=""
      data-placed={shown ? "" : undefined}
      data-stretched={shown?.width === undefined ? undefined : ""}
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
      {stretchable ? (
        <div
          aria-hidden="true"
          data-toolbar-block-stretch=""
          className="absolute top-1.5 -right-1 bottom-2.5 z-10 flex w-2 cursor-ew-resize touch-none justify-center opacity-0 group-hover/block:opacity-100 pointer-coarse:opacity-100"
          onPointerDown={stretch}
          onDoubleClick={unstretch}
        >
          <div className="h-full w-0.5 rounded-full bg-muted-foreground/60" />
        </div>
      ) : null}
    </div>
  );
}
