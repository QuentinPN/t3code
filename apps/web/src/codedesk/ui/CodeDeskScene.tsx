import { parseScopedProjectKey, parseScopedThreadKey } from "@t3tools/client-runtime/environment";
import { useRouter } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { ArrowLeftIcon } from "lucide-react";
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useState } from "react";

import { WorkspacePageHeader } from "../../components/WorkspacePageHeader";
import { Button } from "../../components/ui/button";
import { contextMenuSourceOf } from "../../contextMenuSource";
import { isElectron } from "../../env";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { buildThreadRouteParams } from "../../threadRoutes";
import { paintScene } from "../art/paintScene";
import { useCast } from "../data/useCast";
import { useCodeDeskInput } from "../data/useCodeDeskInput";
import { useCodeDeskProfile } from "../data/profileStore";
import { Stage } from "../engine/Stage";
import { useCamera } from "../engine/useCamera";
import type { Room } from "../model/office";
import type { CharacterState } from "../model/presence";
import {
  placedRooms,
  sceneTargets,
  sceneWorld,
  targetAt,
  targetId,
  type SceneTarget,
} from "../scene/layout";
import { useCharacterContextMenu } from "./useCharacterContextMenu";
import { createSceneState, nextOffice, type KeptOffice } from "../scene/sceneState";

const CLOCK_MS = 60_000;

function stateLabel(gt: ReturnType<typeof useGT>, state: CharacterState) {
  switch (state) {
    case "working":
      return gt`Working`;
    case "permission":
      return gt`Needs permission`;
    case "question":
      return gt`Has a question`;
    case "error":
      return gt`Failed`;
    case "finished":
      return gt`Finished`;
    case "idle":
      return gt`Idle`;
    case "sleeping":
    case "resting":
      return gt`Asleep`;
  }
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.closest("input, textarea, select") !== null);

/** The time the scene shows: refreshed each minute while the page is visible. */
function useMinuteClock() {
  const [now, setNow] = useState(Date.now);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The wall clock is external: one timer, paused while the page is hidden.
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    const tick = () => {
      const time = Date.now();
      setNow((shown) =>
        Math.floor(shown / CLOCK_MS) === Math.floor(time / CLOCK_MS) ? shown : time,
      );
    };
    const start = () => {
      if (timer !== null || document.hidden) return;
      timer = setInterval(tick, CLOCK_MS);
    };
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (document.hidden) return stop();
      tick();
      start();
    };
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  return now;
}

export function CodeDeskScene({ selectedThreadKey }: { selectedThreadKey: string | null }) {
  const gt = useGT();
  const router = useRouter();
  const newThread = useNewThreadHandler();
  const input = useCodeDeskInput();
  const now = useMinuteClock();
  const cast = useCast(input.threads, now);
  const self = useCodeDeskProfile().profile.crew.find((member) => member.self)?.look ?? null;
  const selfKey = JSON.stringify(self);
  const [scene] = useState(createSceneState);
  const [kept, setKept] = useState<KeptOffice | null>(null);
  const [zoomedKey, setZoomedKey] = useState<string | null>(null);
  const [hover, setHover] = useState<{
    readonly target: SceneTarget;
    /** Where the pointer came onto it, in the scene's CSS pixels. */
    readonly x: number;
    readonly y: number;
  } | null>(null);
  const hovered = hover?.target ?? null;

  const next = nextOffice(kept, { ...input, now, cast });
  if (next !== kept) setKept(next);
  const { office, signature } = next;
  const zoomedRoom = office.rooms.find(({ key }) => key === zoomedKey) ?? null;
  const zoomed = zoomedRoom !== null;
  const placed = placedRooms(office, zoomedRoom?.key ?? null);
  const world = sceneWorld(office, zoomed);
  const camera = useCamera(zoomedRoom ? `room:${zoomedRoom.key}` : "overview");
  const hoveredId = targetId(hovered);

  const labelOf = (room: Room) =>
    room.kind === "home" ? gt`Home` : room.kind === "lounge" ? gt`Lounge` : room.label;

  const showOverview = () => {
    setZoomedKey(null);
    setHover(null);
  };

  // Only an Escape from inside the scene (not a portalled menu, not the thread panel) zooms out.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (!zoomed || event.key !== "Escape" || event.defaultPrevented) return;
    if (event.nativeEvent.isComposing || isTyping(event.target)) return;
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
    event.preventDefault();
    showOverview();
  };

  const openThread = (threadKey: string) => {
    const ref = parseScopedThreadKey(threadKey);
    if (ref)
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(ref),
      });
  };

  const showCharacterMenu = useCharacterContextMenu({
    presentThreadKeys: [...cast.keys()],
    openThread,
  });

  const targetOf = (point: { x: number; y: number }) => {
    scene.sync(office, false, performance.now());
    return targetAt(
      point,
      placed,
      sceneTargets(placed, office.rooms, scene.actors, zoomed),
      zoomed,
    );
  };

  const act = (target: SceneTarget | null) => {
    if (!target) return;
    if (target.kind === "thread") openThread(target.threadKey);
    else if (target.kind === "room") {
      setZoomedKey(target.roomKey);
      setHover(null);
    } else {
      const ref = parseScopedProjectKey(target.projectKey);
      if (ref) void newThread(ref);
    }
  };

  const projectRooms = office.rooms.filter((room) => room.kind === "project");
  const characters = office.rooms.flatMap((room) => (room.kind === "home" ? [] : room.characters));
  const hoveredTitle =
    hovered?.kind === "thread"
      ? characters.find(({ key }) => key === hovered.threadKey)?.title
      : hovered?.kind === "newThread"
        ? gt`New thread`
        : undefined;

  return (
    <section
      aria-label={gt`CodeDesk scene`}
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-background"
      onKeyDown={onKeyDown}
    >
      {/* The desktop window only moves where CSS opts in, so keep a titlebar strip. */}
      {isElectron ? <WorkspacePageHeader electron /> : null}
      {/* Focusable so a click on the canvas puts focus in the scene, where Escape zooms out. */}
      <div tabIndex={-1} className="relative min-h-0 flex-1 outline-none">
        <Stage
          world={world}
          camera={camera}
          label={gt`CodeDesk office: each character is a thread`}
          invalidateKey={`${signature}|${hoveredId}|${selectedThreadKey}|${now}|${zoomedRoom?.key}|${selfKey}`}
          step={(dtMs, reducedMotion, time) =>
            scene.step(office, dtMs, reducedMotion, time, selectedThreadKey) || self !== null
          }
          paint={(context, frame) => {
            scene.sync(office, frame.reducedMotion, frame.time);
            paintScene(context, {
              placed,
              rooms: office.rooms,
              actors: scene.actors,
              hovered,
              selectedThreadKey,
              now,
              time: frame.time,
              reducedMotion: frame.reducedMotion,
              self,
              labelOf,
            });
          }}
          cursorAt={(point) => (targetOf(point) ? "pointer" : undefined)}
          onPointerMove={(point, event) => {
            const target = targetOf(point);
            if (targetId(target) === hoveredId) return;
            setHover(target && { target, x: event.offsetX, y: event.offsetY });
          }}
          onPointerLeave={() => setHover(null)}
          onClick={(point) => act(targetOf(point))}
          onContextMenu={(point, event) => {
            const target = targetOf(point);
            if (target?.kind !== "thread") return;
            event.preventDefault();
            void showCharacterMenu(
              target.threadKey,
              { x: event.clientX, y: event.clientY },
              contextMenuSourceOf(event),
            );
          }}
        />
        {hover && hoveredTitle ? (
          <div
            aria-hidden
            className="pointer-events-none absolute z-10 max-w-64 truncate rounded-md border bg-popover px-2 py-1 text-popover-foreground text-xs shadow-md"
            style={{ left: hover.x + 12, top: hover.y + 16 }}
          >
            {hoveredTitle}
          </div>
        ) : null}
        {zoomed ? (
          <Button
            size="compact"
            variant="outline"
            className="absolute top-3 left-3"
            onClick={showOverview}
          >
            <ArrowLeftIcon />
            {gt`All rooms`}
          </Button>
        ) : null}
        <ul className="sr-only" aria-label={gt`Threads in the office`}>
          {characters.map((character) => (
            <li key={character.key}>
              <button
                type="button"
                aria-current={character.key === selectedThreadKey ? "true" : undefined}
                onClick={() => openThread(character.key)}
              >
                {`${character.title} (${stateLabel(gt, character.state)})`}
              </button>
            </li>
          ))}
        </ul>
        <ul className="sr-only" aria-label={gt`Project rooms`}>
          {projectRooms.map((room) => (
            <li key={room.key}>
              <button type="button" onClick={() => setZoomedKey(room.key)}>
                {gt`Open room ${{ project: room.label }}`}
              </button>
              <button
                type="button"
                onClick={() => act({ kind: "newThread", projectKey: room.key })}
              >
                {gt`New thread in ${{ project: room.label }}`}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
