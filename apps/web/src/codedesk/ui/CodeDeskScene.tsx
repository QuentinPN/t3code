import { parseScopedProjectKey, parseScopedThreadKey } from "@t3tools/client-runtime/environment";
import { useRouter } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { ArrowLeftIcon } from "lucide-react";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { WorkspacePageHeader } from "../../components/WorkspacePageHeader";
import { Button } from "../../components/ui/button";
import { Toggle, ToggleGroup } from "../../components/ui/toggle-group";
import { cn } from "../../lib/utils";
import { COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS } from "../../workspaceTitlebar";
import { contextMenuSourceOf } from "../../contextMenuSource";
import { isElectron } from "../../env";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { buildThreadRouteParams } from "../../threadRoutes";
import { AMBIANCE_IDS, designOf } from "../art/ambiances/index";
import { callOf, designOfHome } from "../art/home/index";
import { petChoiceOf } from "../art/pets-hd/species";
import { paintScene } from "../art/paintScene";
import { chooseSeat, useChosenSeats, usePinnedOnly } from "../data/deviceStore";
import { useCast } from "../data/useCast";
import { useCodeDeskInput } from "../data/useCodeDeskInput";
import { useCodeDeskProfile } from "../data/profileStore";
import { useTriedFestival } from "../data/triedFestival";
import { shownTime, useTriedHour } from "../data/triedHour";
import { Stage } from "../engine/Stage";
import { useCamera } from "../engine/useCamera";
import { ambianceOf } from "../model/ambiance";
import { festiveDay } from "../model/festivals";
import { shownOffice, type ProjectRoom, type Room } from "../model/office";
import type { CharacterState } from "../model/presence";
import {
  placedRooms,
  sceneTargets,
  sceneWorld,
  targetAt,
  targetId,
  type SceneTarget,
} from "../scene/layout";
import { cuddlePet, petIn, stepPet, type PetActor, type ScenePet } from "../scene/pet";
import { petLabel } from "./pets";
import { useCharacterContextMenu } from "./useCharacterContextMenu";
import { useRoomContextMenu } from "./useRoomContextMenu";
import { createSceneState, nextOffice, type KeptOffice } from "../scene/sceneState";

// A press that moves less than this is still a click.
const DRAG_THRESHOLD_PX = 4;
const CLOCK_MS = 60_000;
/** The frames' clock, read in pointer handlers to sync the walkers before a hit test. */
const frameClock = () => performance.now();

// Out of sight until the keyboard reaches it, then a labelled chip over the scene's corner.
const KEYBOARD_CHIP =
  "sr-only outline-none focus-visible:not-sr-only focus-visible:absolute focus-visible:bottom-3 focus-visible:left-3 focus-visible:z-20 focus-visible:max-w-[calc(100%-1.5rem)] focus-visible:truncate focus-visible:rounded-md focus-visible:border focus-visible:bg-popover focus-visible:px-2 focus-visible:py-1 focus-visible:text-popover-foreground focus-visible:text-xs focus-visible:shadow-md focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background";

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
/** A character pressed in a zoomed room: dragged to another desk once it moves far enough. */
interface Press {
  readonly threadKey: string;
  readonly x: number;
  readonly y: number;
  dragging: boolean;
}

export function CodeDeskScene({ selectedThreadKey }: { selectedThreadKey: string | null }) {
  const gt = useGT();
  const router = useRouter();
  const newThread = useNewThreadHandler();
  const input = useCodeDeskInput();
  const now = useMinuteClock();
  const cast = useCast(input.threads, now);
  const { profile } = useCodeDeskProfile();
  const triedHour = useTriedHour();
  const heldMembers = new Set([...cast.values()].map(({ memberId }) => memberId));
  const life = {
    enabled: profile.officeLife,
    free: profile.crew.filter((member) => !member.self && !heldMembers.has(member.id)),
  };
  const triedFestival = useTriedFestival();
  const day = festiveDay(new Date(now), profile.crew, {
    enabled: profile.festivals,
    tried: triedFestival,
  });
  const dayKey = `${day.festival}:${[...day.guests].join(",")}`;
  const self = profile.crew.find((member) => member.self)?.look ?? null;
  const selfKey = JSON.stringify(self);
  const homeDesign = designOfHome(profile.home);
  const petChoice = profile.pet ? petChoiceOf(profile.pet) : null;
  const petName = profile.pet?.name?.trim() || (petChoice ? petLabel(gt, petChoice) : "");
  const petActor = useRef<PetActor | null>(null);
  // Under reduced motion the stage only repaints when told: a cuddle tells it.
  const [cuddles, setCuddles] = useState(0);
  const [pinnedOnly, setPinnedOnly] = usePinnedOnly();
  const chosenSeats = useChosenSeats();
  const [scene] = useState(createSceneState);
  const occupied = useSyncExternalStore(scene.subscribe, scene.occupied);
  const [kept, setKept] = useState<KeptOffice | null>(null);
  const [zoomedKey, setZoomedKey] = useState<string | null>(null);
  const [hover, setHover] = useState<{
    readonly target: SceneTarget;
    /** Where the pointer came onto it, in the scene's CSS pixels. */
    readonly x: number;
    readonly y: number;
  } | null>(null);
  const [draggedKey, setDraggedKey] = useState<string | null>(null);
  const press = useRef<Press | null>(null);
  // The click that ends a drag is not a click on the scene.
  const swallowClick = useRef(false);
  const hovered = hover?.target ?? null;
  // The keyboard's target: the scene lights it like a hovered one.
  const [focused, setFocused] = useState<SceneTarget | null>(null);
  const focusing = (target: SceneTarget) => ({
    onFocus: () => setFocused(target),
    onBlur: () => setFocused(null),
  });

  const next = nextOffice(
    kept,
    {
      ...input,
      now,
      cast,
      home: { id: homeDesign.id, layout: homeDesign.layout },
      pinnedProjectKeys: new Set(profile.pinnedProjects),
      chosenSeats,
      ambianceOf: (projectKey) => designOf(ambianceOf(projectKey, profile.ambiance, AMBIANCE_IDS)),
    },
    occupied,
  );
  if (next !== kept) setKept(next);
  // Everyone walks in the whole office; the filter only picks the rooms shown.
  const { office: wholeOffice, signature } = next;
  const office = shownOffice(wholeOffice, pinnedOnly);
  const call = callOf(office.rooms);
  const zoomedRoom = office.rooms.find(({ key }) => key === zoomedKey) ?? null;
  const zoomed = zoomedRoom !== null;
  const placed = placedRooms(office, zoomedRoom?.key ?? null);
  const world = sceneWorld(office, zoomed);
  const camera = useCamera(zoomedRoom ? `room:${zoomedRoom.key}` : "overview");
  const hoveredId = targetId(hovered);
  // A button that unmounts while focused never blurs, so a gone target lets hover back in.
  const focusShown =
    focused?.kind === "pet"
      ? petChoice !== null
      : office.rooms.some((room) =>
          focused?.kind === "thread"
            ? room.kind !== "home" && room.characters.some((c) => c.key === focused.threadKey)
            : room.key === (focused?.kind === "room" ? focused.roomKey : focused?.projectKey),
        );
  const highlighted = focusShown ? focused : hovered;
  const highlightedId = targetId(highlighted);
  const projectRooms = office.rooms.filter((room): room is ProjectRoom => room.kind === "project");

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
  const showRoomMenu = useRoomContextMenu(
    wholeOffice.rooms.filter((room) => room.kind === "project").map(({ key }) => key),
  );

  /** The pet at home at `time`, living in the home shown; null without one. */
  const scenePet = (time: number): ScenePet | null => {
    if (!petChoice) return null;
    petActor.current = petIn(petActor.current, homeDesign, time);
    return { actor: petActor.current, choice: petChoice };
  };

  const cuddle = () => {
    const time = frameClock();
    const pet = scenePet(time);
    if (!pet) return;
    cuddlePet(pet.actor, time);
    setCuddles((count) => count + 1);
  };

  const targetOf = (point: { x: number; y: number }) => {
    const time = frameClock();
    scene.sync(wholeOffice, false, time);
    return targetAt(
      point,
      placed,
      sceneTargets(placed, scene.actors, zoomed, scenePet(time)),
      zoomed,
    );
  };

  /** The free desk of the zoomed room under a point: where a dragged character may go. */
  const freeDeskAt = (point: { x: number; y: number }) => {
    const target = targetOf(point);
    return target?.kind === "newThread" &&
      target.seat !== undefined &&
      target.projectKey === zoomedRoom?.key
      ? { ...target, seat: target.seat }
      : null;
  };

  const act = (target: SceneTarget | null) => {
    if (!target) return;
    if (target.kind === "pet") cuddle();
    else if (target.kind === "thread") openThread(target.threadKey);
    else if (target.kind === "room") {
      setZoomedKey(target.roomKey);
      setHover(null);
    } else {
      const ref = parseScopedProjectKey(target.projectKey);
      if (ref) void newThread(ref);
    }
  };

  const characters = office.rooms.flatMap((room) => (room.kind === "home" ? [] : room.characters));
  const hoveredTitle =
    hovered?.kind === "pet"
      ? petName
      : hovered?.kind === "thread"
        ? characters.find(({ key }) => key === hovered.threadKey)?.title
        : hovered?.kind === "newThread" && draggedKey === null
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
          invalidateKey={`${signature}|${highlightedId}|${selectedThreadKey}|${now}|${zoomedRoom?.key}|${selfKey}|${pinnedOnly}|${JSON.stringify(petChoice)}|${cuddles}|${dayKey}|${triedHour}|${profile.hideNames}`}
          step={(dtMs, reducedMotion, time) => {
            const pet = scenePet(time);
            if (pet) stepPet(pet.actor, dtMs, time, reducedMotion);
            const living = scene.step(
              wholeOffice,
              dtMs,
              reducedMotion,
              time,
              selectedThreadKey,
              life,
            );
            return living || self !== null || pet !== null;
          }}
          paint={(context, frame) => {
            scene.sync(wholeOffice, frame.reducedMotion, frame.time);
            paintScene(context, {
              placed,
              actors: scene.actors,
              hovered: highlighted,
              selectedThreadKey,
              now: shownTime(now, triedHour),
              time: frame.time,
              reducedMotion: frame.reducedMotion,
              self,
              pet: scenePet(frame.time),
              call,
              labelOf,
              day,
              visitors: scene.visitors,
              hideNames: profile.hideNames,
            });
          }}
          cursorAt={(point) =>
            draggedKey !== null ? "grabbing" : targetOf(point) ? "pointer" : undefined
          }
          onPointerDown={(point, event) => {
            swallowClick.current = false;
            press.current = null;
            if (event.button !== 0 || zoomedRoom?.kind !== "project") return;
            const target = targetOf(point);
            if (target?.kind !== "thread") return;
            if (!zoomedRoom.characters.some(({ key }) => key === target.threadKey)) return;
            press.current = {
              threadKey: target.threadKey,
              x: event.clientX,
              y: event.clientY,
              dragging: false,
            };
          }}
          onPointerMove={(point, event) => {
            const held = press.current;
            if (held && (event.buttons & 1) === 0) {
              press.current = null;
              setDraggedKey(null);
            } else if (held) {
              if (
                !held.dragging &&
                Math.hypot(event.clientX - held.x, event.clientY - held.y) > DRAG_THRESHOLD_PX
              ) {
                held.dragging = true;
                setDraggedKey(held.threadKey);
                if (event.target instanceof Element)
                  event.target.setPointerCapture(event.pointerId);
              }
              if (held.dragging) {
                const desk = freeDeskAt(point);
                if (targetId(desk) !== hoveredId) {
                  setHover(desk && { target: desk, x: event.offsetX, y: event.offsetY });
                }
                return;
              }
            }
            const target = targetOf(point);
            if (targetId(target) === hoveredId) return;
            setHover(target && { target, x: event.offsetX, y: event.offsetY });
          }}
          onPointerUp={(point) => {
            const held = press.current;
            press.current = null;
            if (!held?.dragging) return;
            swallowClick.current = true;
            setDraggedKey(null);
            setHover(null);
            // Dropped anywhere but on a free desk of its room, it stays where it was.
            const desk = freeDeskAt(point);
            if (desk) chooseSeat(held.threadKey, { roomKey: desk.projectKey, seat: desk.seat });
          }}
          onPointerLeave={() => {
            if (press.current?.dragging !== true) setHover(null);
          }}
          onClick={(point) => {
            if (swallowClick.current) {
              swallowClick.current = false;
              return;
            }
            act(targetOf(point));
          }}
          onContextMenu={(point, event) => {
            const target = targetOf(point);
            const at = { x: event.clientX, y: event.clientY };
            if (target?.kind === "thread") {
              event.preventDefault();
              void showCharacterMenu(target.threadKey, at, contextMenuSourceOf(event));
              return;
            }
            const roomKey =
              target?.kind === "room"
                ? target.roomKey
                : target?.kind === "newThread"
                  ? target.projectKey
                  : zoomedRoom?.key;
            const room = projectRooms.find(({ key }) => key === roomKey);
            if (!room) return;
            event.preventDefault();
            void showRoomMenu(room, at, contextMenuSourceOf(event));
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
        <div className={cn("absolute top-3 left-0 pl-3", COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS)}>
          {zoomed ? (
            <Button size="compact" variant="outline" onClick={showOverview}>
              <ArrowLeftIcon />
              {gt`All rooms`}
            </Button>
          ) : (
            <div className="flex flex-col items-start gap-2">
              <div className="rounded-lg bg-background/80">
                <ToggleGroup
                  aria-label={gt`Rooms shown`}
                  value={[pinnedOnly ? "pinned" : "all"]}
                  onValueChange={(value) => {
                    if (value[0] === "all" || value[0] === "pinned") {
                      setPinnedOnly(value[0] === "pinned");
                    }
                  }}
                >
                  <Toggle value="all">{gt`All rooms`}</Toggle>
                  <Toggle value="pinned">{gt`Pinned rooms`}</Toggle>
                </ToggleGroup>
              </div>
              {pinnedOnly && projectRooms.length === 0 ? (
                <p className="rounded-md bg-background/80 px-2 py-1 text-muted-foreground text-xs">
                  {gt`No pinned rooms yet. Right-click a room to pin it.`}
                </p>
              ) : null}
            </div>
          )}
        </div>
        <ul aria-label={gt`Threads in the office`}>
          {characters.map((character) => (
            <li key={character.key}>
              <button
                type="button"
                className={KEYBOARD_CHIP}
                aria-current={character.key === selectedThreadKey ? "true" : undefined}
                onClick={() => openThread(character.key)}
                {...focusing({ kind: "thread", threadKey: character.key })}
              >
                {`${character.title} (${stateLabel(gt, character.state)})`}
              </button>
            </li>
          ))}
        </ul>
        {petChoice ? (
          <button
            type="button"
            className={KEYBOARD_CHIP}
            onClick={cuddle}
            {...focusing({ kind: "pet" })}
          >
            {gt({ context: "verb, stroke the animal" })`Pet ${{ name: petName }}`}
          </button>
        ) : null}
        <ul aria-label={gt`Project rooms`}>
          {projectRooms.map((room) => (
            <li key={room.key}>
              <button
                type="button"
                className={KEYBOARD_CHIP}
                onClick={() => setZoomedKey(room.key)}
                {...focusing({ kind: "room", roomKey: room.key })}
              >
                {room.pinned
                  ? gt`Open pinned room ${{ project: room.label }}`
                  : gt`Open room ${{ project: room.label }}`}
              </button>
              <button
                type="button"
                className={KEYBOARD_CHIP}
                onClick={() => act({ kind: "newThread", projectKey: room.key })}
                {...focusing({ kind: "newThread", projectKey: room.key })}
              >
                {gt`New thread in ${{ project: room.label }}`}
              </button>
              <button
                type="button"
                className={KEYBOARD_CHIP}
                {...focusing({ kind: "room", roomKey: room.key })}
                onClick={(event) => {
                  const box = event.currentTarget.getBoundingClientRect();
                  void showRoomMenu(room, { x: box.left, y: box.bottom });
                }}
              >
                {gt`Options for room ${{ project: room.label }}`}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
