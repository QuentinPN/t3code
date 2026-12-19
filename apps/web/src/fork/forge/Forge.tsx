import "./forge.css";

import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { type M, useGT, useMessages } from "gt-react";
import { SettingsIcon } from "lucide-react";
import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

import { ProjectFavicon } from "~/components/ProjectFavicon";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { useNowMinute } from "~/hooks/useNowMinute";
import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";
import { useProjects } from "~/state/entities";
import { useForkExtensionEnabled } from "../extensions";
import { useHomeThreads } from "../homeWidgets/useHomeThreads";
import { setBoardOpen, useBoardOpen, useBoardRoot } from "../kanban/boardStore";
import { boardAgents, threadAgents, type ForgeAgent } from "./agents";
import { saveForgeSettings, useForgeSettings, type ForgeSettings } from "./config";
import {
  attachCanvas,
  clickAt,
  detachCanvas,
  frameRoom,
  getLegend,
  hoverAt,
  resizeScene,
  STRIP_CSS_HEIGHT,
  subscribeLegend,
  updateForge,
  type SceneKind,
} from "./engine";
import { resolveLook } from "./look";

function ForgeSync({
  agents,
  board,
  threadId,
  settings,
}: {
  readonly agents: readonly ForgeAgent[];
  readonly board: boolean;
  readonly threadId: string | null;
  readonly settings: ForgeSettings;
}) {
  // The minute clock is UTC without a zone; the forge reads the local date from it.
  const minute = useNowMinute();
  const look = resolveLook(settings, new Date(Date.parse(`${minute}Z`)), { threadId, board });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the agents and the look to the canvas engine, which paints outside React
  useEffect(() => updateForge(agents, board, look), [agents, board, look]);
  return null;
}

const canvasRef = (kind: SceneKind) => (canvas: HTMLCanvasElement | null) => {
  if (!canvas) return;
  attachCanvas(kind, canvas);
  return () => detachCanvas(kind, canvas);
};

// The room keeps its anvils out of the chat's message column, which the strip's slot above the
// composer spans; in room mode that slot holds this probe instead of the strip.
let columnProbe: HTMLElement | null = null;
let roomFrame: {
  readonly host: HTMLElement;
  readonly board: boolean;
  readonly header: HTMLElement | null;
} | null = null;

function measureRoom() {
  if (!roomFrame) return;
  const { host, board, header } = roomFrame;
  const box = host.getBoundingClientRect();
  const column = board ? null : columnProbe?.getBoundingClientRect();
  const top = header ? header.getBoundingClientRect().bottom - box.top : 0;
  frameRoom(board, top, column?.width ? [column.left - box.left, column.right - box.left] : null);
  resizeScene("room", box.width, box.height);
}

function ColumnProbe() {
  return (
    <div
      aria-hidden
      className="h-0"
      ref={(probe) => {
        if (!probe) return;
        columnProbe = probe;
        // The column also moves without resizing when a side panel opens beside the chat.
        const stop = observeResize(
          [probe, probe.closest("[data-chat-column]") ?? probe],
          measureRoom,
        );
        return () => {
          stop();
          if (columnProbe === probe) columnProbe = null;
        };
      }}
    />
  );
}

function showTip(
  tip: HTMLElement | null,
  host: HTMLElement,
  event: { clientX: number; clientY: number },
  label: string | null,
) {
  if (!tip) return;
  tip.textContent = label ?? "";
  if (!label) return;
  const box = host.getBoundingClientRect();
  tip.style.left = `${Math.max(4, Math.min(event.clientX - box.left + 12, box.width - tip.offsetWidth - 4))}px`;
  tip.style.top = `${Math.max(2, event.clientY - box.top - 26)}px`;
}

function Tip({ tipRef }: { readonly tipRef: RefObject<HTMLDivElement | null> }) {
  return (
    <div
      ref={tipRef}
      aria-hidden
      data-fork-forge="label"
      className="pointer-events-none absolute z-20 max-w-65 truncate px-1.5 empty:hidden"
    />
  );
}

// On the board the room lies under the columns, so the board's own events are read where they
// land on empty space, never on its cards or controls, and never stopped.
const CONTROLS =
  "button, a, input, select, textarea, label, [contenteditable], header, [role=button], [role=option]";

function listenBoardPointer(
  root: HTMLElement,
  tipRef: RefObject<HTMLDivElement | null>,
  resolve: M,
) {
  const onMove = (event: PointerEvent) => {
    const onFloor = event.target instanceof Element && !event.target.closest(CONTROLS);
    const { hot, label } = onFloor
      ? hoverAt("room", event.clientX, event.clientY, resolve)
      : { hot: false, label: null };
    root.style.cursor = hot ? "pointer" : "";
    showTip(tipRef.current, root, event, label);
  };
  const onClick = (event: MouseEvent) => {
    if (event.target instanceof Element && !event.target.closest(CONTROLS))
      clickAt("room", event.clientX, event.clientY);
  };
  root.addEventListener("pointermove", onMove, { passive: true });
  root.addEventListener("click", onClick);
  return () => {
    root.removeEventListener("pointermove", onMove);
    root.removeEventListener("click", onClick);
    root.style.cursor = "";
  };
}

function StripView({ board, label }: { readonly board: boolean; readonly label: string }) {
  const gt = useGT();
  const messages = useMessages();
  const tipRef = useRef<HTMLDivElement>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const { hot, label: tip } = hoverAt("strip", event.clientX, event.clientY, messages);
    event.currentTarget.style.cursor = hot ? "pointer" : "";
    const host = event.currentTarget.parentElement;
    if (host) showTip(tipRef.current, host, event, tip);
  };
  return (
    <section
      aria-label={gt`Forge`}
      ref={(box) => {
        if (!box) return;
        return observeResize(box, () =>
          resizeScene("strip", box.getBoundingClientRect().width, STRIP_CSS_HEIGHT),
        );
      }}
      data-fork-forge="strip"
      className={cn(
        "relative h-[90px] overflow-hidden select-none",
        board ? "w-full flex-none" : "-mb-px",
      )}
    >
      <canvas
        ref={canvasRef("strip")}
        aria-hidden
        className="block [image-rendering:pixelated]"
        onPointerMove={onPointerMove}
        onPointerLeave={(event) => {
          event.currentTarget.style.cursor = "";
          if (tipRef.current) tipRef.current.textContent = "";
        }}
        onClick={(event) => clickAt("strip", event.clientX, event.clientY)}
        // Keeps the focus in the composer.
        onMouseDown={(event) => event.preventDefault()}
      />
      <span role="status" className="sr-only">
        {label}
      </span>
      <Tip tipRef={tipRef} />
      {board ? <Legend room={false} /> : null}
    </section>
  );
}

function RoomView({
  board,
  tipRef,
}: {
  readonly board: boolean;
  readonly tipRef?: RefObject<HTMLDivElement | null>;
}) {
  const messages = useMessages();
  const headerRef = useRef<HTMLDivElement>(null);
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-1 overflow-hidden"
      ref={(host) => {
        const parent = host?.parentElement;
        if (!host || !parent) return;
        // Scopes forge.css's room rules to the pane this room sits behind.
        parent.setAttribute("data-fork-forge-room", board ? "board" : "chat");
        const header = board
          ? parent.querySelector<HTMLElement>(":scope > header")
          : headerRef.current;
        roomFrame = { host, board, header };
        const stopResize = observeResize(header ? [host, header] : host, measureRoom);
        const stopPointer = board && tipRef ? listenBoardPointer(parent, tipRef, messages) : null;
        return () => {
          stopResize();
          stopPointer?.();
          parent.removeAttribute("data-fork-forge-room");
          if (roomFrame?.host === host) roomFrame = null;
        };
      }}
    >
      <canvas ref={canvasRef("room")} className="block [image-rendering:pixelated]" />
      {board ? null : (
        <div ref={headerRef} className="absolute inset-x-0 top-0 h-(--workspace-topbar-height)" />
      )}
    </div>
  );
}

function Legend({ room }: { readonly room: boolean }) {
  const gt = useGT();
  const legend = useSyncExternalStore(subscribeLegend, getLegend, getLegend);
  const projects = useProjects();
  if (!legend || (legend.chips.length === 0 && legend.extra === 0)) return null;
  const chip = "inline-flex items-center gap-1 whitespace-nowrap px-1.5";
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute flex max-w-[calc(100%-72px)] flex-wrap gap-1",
        room ? "bottom-2.5 left-12 z-10" : "top-1.5 left-9",
      )}
    >
      {legend.chips.map(({ key, color }) => {
        const project = projects.find(
          (candidate) => `${candidate.environmentId}/${candidate.id}` === key,
        );
        return (
          <span key={key} data-fork-forge="label" className={chip}>
            <span data-fork-forge="swatch" className="size-2" style={{ background: color }} />
            {project ? <ProjectFavicon project={project} className="size-3" /> : null}
            <span>{project?.title ?? gt`No project`}</span>
          </span>
        );
      })}
      {legend.extra > 0 ? (
        <span data-fork-forge="label" className={chip}>{gt`+${{ count: legend.extra }}`}</span>
      ) : null}
    </div>
  );
}

/** The mode switch and the settings gear, bottom-right of the window or of the board. */
function ForgeButtons({
  settings,
  board,
}: {
  readonly settings: ForgeSettings;
  readonly board: boolean;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const room = settings.mode === "room";
  const toggleLabel = room
    ? gt`Forge: back to the strip`
    : board
      ? gt`Forge: fill the board with the forge room`
      : gt`Forge: fill the chat with the forge room`;
  const settingsLabel = gt`Forge settings`;
  const place = board
    ? cn("absolute z-10", room ? "bottom-2.5" : "bottom-[98px]")
    : "fixed bottom-2.5 z-45";
  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label={settingsLabel}
              data-fork-forge="button"
              className={cn("right-8 flex items-center justify-center", place)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setBoardOpen(false);
                void navigate({ to: "/settings/extensions" });
              }}
            />
          }
        >
          <SettingsIcon className="size-3" aria-hidden />
        </TooltipTrigger>
        <TooltipPopup side="top">{settingsLabel}</TooltipPopup>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label={toggleLabel}
              data-room={room || undefined}
              data-fork-forge="button toggle"
              className={cn("right-2.5", place)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => saveForgeSettings(settings, { mode: room ? "strip" : "room" })}
            />
          }
        />
        <TooltipPopup side="top">{toggleLabel}</TooltipPopup>
      </Tooltip>
    </>
  );
}

function useForgeLabel(agents: readonly ForgeAgent[]) {
  const gt = useGT();
  const working = agents.filter((agent) => agent.state === "work").length;
  const asking = agents.length - working;
  const parts = [];
  if (working) parts.push(gt`${{ count: working }} at work`);
  if (asking) parts.push(gt`${{ count: asking }} waiting on you`);
  return parts.join(" · ") || gt`Quiet forge`;
}

function ChatStripView({
  threadRef,
  settings,
}: {
  readonly threadRef: ScopedThreadRef | null;
  readonly settings: ForgeSettings;
}) {
  const agents = threadAgents(useHomeThreads(), threadRef ? scopedThreadKey(threadRef) : null);
  const label = useForgeLabel(agents);
  return (
    <>
      <ForgeSync
        agents={agents}
        board={false}
        threadId={threadRef?.threadId ?? null}
        settings={settings}
      />
      <StripView board={false} label={label} />
    </>
  );
}

function ChatStrip({ threadRef }: { readonly threadRef: ScopedThreadRef | null }) {
  const settings = useForgeSettings();
  const boardOpen = useBoardOpen();
  if (!settings.visible || boardOpen) return null;
  return (
    <>
      {settings.mode === "room" ? (
        <ColumnProbe />
      ) : (
        <ChatStripView threadRef={threadRef} settings={settings} />
      )}
      {createPortal(<ForgeButtons settings={settings} board={false} />, document.body)}
    </>
  );
}

/** Above the composer of the open thread: the strip, or in room mode the column the room keeps clear. */
export function ForgeStrip({ threadRef }: { readonly threadRef: ScopedThreadRef | null }) {
  return useForkExtensionEnabled("forge") ? <ChatStrip threadRef={threadRef} /> : null;
}

function ChatRoomView({
  threadRef,
  settings,
}: {
  readonly threadRef: ScopedThreadRef | null;
  readonly settings: ForgeSettings;
}) {
  const agents = threadAgents(useHomeThreads(), threadRef ? scopedThreadKey(threadRef) : null);
  return (
    <>
      <ForgeSync
        agents={agents}
        board={false}
        threadId={threadRef?.threadId ?? null}
        settings={settings}
      />
      <RoomView board={false} />
    </>
  );
}

function ChatRoom({ threadRef }: { readonly threadRef: ScopedThreadRef | null }) {
  const settings = useForgeSettings();
  const boardOpen = useBoardOpen();
  if (!settings.visible || settings.mode !== "room" || boardOpen) return null;
  return <ChatRoomView threadRef={threadRef} settings={settings} />;
}

/** Behind the chat pane, in room mode. The first child of the pane it fills. */
export function ForgeRoom({ threadRef }: { readonly threadRef: ScopedThreadRef | null }) {
  return useForkExtensionEnabled("forge") ? <ChatRoom threadRef={threadRef} /> : null;
}

function BoardForgeView({
  root,
  settings,
}: {
  readonly root: HTMLElement;
  readonly settings: ForgeSettings;
}) {
  const agents = boardAgents(useHomeThreads());
  const label = useForgeLabel(agents);
  const tipRef = useRef<HTMLDivElement>(null);
  const room = settings.mode === "room";
  return createPortal(
    <>
      <ForgeSync agents={agents} board threadId={null} settings={settings} />
      {room ? <RoomView board tipRef={tipRef} /> : <StripView board label={label} />}
      {room ? (
        <>
          <Legend room />
          <Tip tipRef={tipRef} />
        </>
      ) : null}
      <ForgeButtons settings={settings} board />
    </>,
    root,
  );
}

function BoardForge({ root }: { readonly root: HTMLElement }) {
  const settings = useForgeSettings();
  return settings.visible ? <BoardForgeView root={root} settings={settings} /> : null;
}

/** On the open board: every agent with something going on, along its bottom or filling it. */
export function ForgeBoard() {
  const enabled = useForkExtensionEnabled("forge");
  const root = useBoardRoot();
  return enabled && root ? <BoardForge root={root} /> : null;
}
