import { parseScopedProjectKey, parseScopedThreadKey } from "@t3tools/client-runtime/environment";
import { DEFAULT_CODEDESK_AMBIANCE } from "@t3tools/contracts";
import { useRouter } from "@tanstack/react-router";
import { useGT, useLocale, useMessages } from "gt-react";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { WorkspacePageHeader } from "../../components/WorkspacePageHeader";
import { contextMenuSourceOf } from "../../contextMenuSource";
import { isElectron } from "../../env";
import { useForkExtensionEnabled } from "../../fork/extensions";
import { openBoardOn } from "../../fork/kanban/boardStore";
import { useThreadTerminalToggle } from "../../components/terminal/useThreadTerminalToggle";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { newThreadStarters } from "../../shortcuts/chatRouteCommands";
import { selectThreadTerminalUiState, useTerminalUiStateStore } from "../../terminalUiStateStore";
import { buildThreadRouteParams } from "../../threadRoutes";
import { AMBIANCE_IDS, designOf } from "../art/ambiances/index";
import { callOf, designOfHome } from "../art/home/index";
import { petChoiceOf } from "../art/pets-hd/species";
import { paintScene } from "../art/paintScene";
import { paintSkyBackdrop, skyMoves } from "../art/sky/index";
import { chooseSeat, useChosenSeats, usePinnedOnly } from "../data/deviceStore";
import { useCast } from "../data/useCast";
import { useCodeDeskInput } from "../data/useCodeDeskInput";
import { useCodeDeskProfile } from "../data/profileStore";
import { useTriedFestival } from "../data/triedFestival";
import { clockReading, shownTime, useTriedHour } from "../data/triedHour";
import { Stage } from "../engine/Stage";
import { useCamera } from "../engine/useCamera";
import { ambianceOf } from "../model/ambiance";
import { castLabel } from "../model/crew";
import { festiveDay } from "../model/festivals";
import { shownOffice, type ProjectRoom, type Room } from "../model/office";
import type { CharacterState } from "../model/presence";
import {
  occupantsOf,
  placedRooms,
  sceneTargets,
  sceneWorld,
  targetAt,
  targetId,
  type SceneTarget,
} from "../scene/layout";
import { SPEECH_MS } from "../model/pet";
import { PET_LINES, petLine } from "../model/petLines";
import { cuddlePet, lineSaid, petIn, stepPet, type PetActor, type ScenePet } from "../scene/pet";
import { petLabel } from "./pets";
import { useCharacterContextMenu } from "./useCharacterContextMenu";
import { useDeskContextMenu } from "./useDeskContextMenu";
import { useRoomContextMenu } from "./useRoomContextMenu";
import { CodeDeskToolbar } from "./toolbar/CodeDeskToolbar";
import { createSceneState, nextOffice, type KeptOffice } from "../scene/sceneState";
import { isGone, leaveSelf, selfIn, sendSelf, stepSelf, type SelfActor } from "../scene/self";

// A press that moves less than this is still a click.
const DRAG_THRESHOLD_PX = 4;
// The hover title is at most max-w-64 wide, drawn 12px after the pointer.
const HOVER_TITLE_MAX_PX = 256 + 12;
const CLOCK_MS = 60_000;
/** The frames' clock, read in pointer handlers to sync the walkers before a hit test. */
const frameClock = () => performance.now();
/** How long a clicked clock's bubble stays. */
const CLOCK_WORDS_MS = 4000;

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
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = () => {
      const time = Date.now();
      setNow((shown) =>
        Math.floor(shown / CLOCK_MS) === Math.floor(time / CLOCK_MS) ? shown : time,
      );
    };
    // Wakes just after each minute turns, so the clocks never lag the real time.
    const start = () => {
      if (timer !== null || document.hidden) return;
      timer = setTimeout(
        () => {
          timer = null;
          tick();
          start();
        },
        CLOCK_MS - (Date.now() % CLOCK_MS) + 50,
      );
    };
    const stop = () => {
      if (timer !== null) clearTimeout(timer);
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
  const messages = useMessages();
  const locale = useLocale();
  const router = useRouter();
  const newThread = useNewThreadHandler();
  const [startNewThread] = useState(() => newThreadStarters(router).startNew);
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
  const selfActor = useRef<SelfActor | null>(null);
  // Under reduced motion the stage only repaints when told: the user sent somewhere tells it.
  const [selfMoves, setSelfMoves] = useState(0);
  // Under reduced motion the stage only repaints when told: a cuddle tells it, and again once
  // the pet's words are over.
  const [cuddles, setCuddles] = useState(0);
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  // The rooms' boards open the Kanban board, as the toolbar's Board button does.
  const boardShown = useForkExtensionEnabled("kanban");
  const wordsOver = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A clicked clock tells the time in a bubble for a few seconds, then repaints without it.
  const [toldClock, setToldClock] = useState<{ roomKey: string; until: number } | null>(null);
  const clockOver = useRef<ReturnType<typeof setTimeout> | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Only clears the words' timer on unmount.
  useEffect(
    () => () => {
      if (wordsOver.current !== null) clearTimeout(wordsOver.current);
      if (clockOver.current !== null) clearTimeout(clockOver.current);
    },
    [],
  );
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
    /** Too near the scene's right edge for the title to fit after the pointer. */
    readonly flip: boolean;
  } | null>(null);
  const [draggedKey, setDraggedKey] = useState<string | null>(null);
  const press = useRef<Press | null>(null);
  // The click that ends a drag is not a click on the scene.
  const swallowClick = useRef(false);
  const hovered = hover?.target ?? null;
  const hoverAt = (target: SceneTarget, event: PointerEvent) => ({
    target,
    x: event.offsetX,
    y: event.offsetY,
    flip:
      event.target instanceof HTMLElement &&
      event.offsetX + HOVER_TITLE_MAX_PX > event.target.clientWidth,
  });
  // The keyboard's target: the scene lights it like a hovered one.
  const [focused, setFocused] = useState<SceneTarget | null>(null);
  const [timeToldByKey, setTimeToldByKey] = useState(false);
  const focusing = (target: SceneTarget) => ({
    onFocus: () => setFocused(target),
    onBlur: () => {
      setFocused(null);
      setTimeToldByKey(false);
    },
  });
  const clockTime = clockReading(now, triedHour, locale);
  // The user's desk toggles the open thread's terminal, else the latest thread's.
  const terminalThreadKey =
    selectedThreadKey ??
    input.threads.reduce<(typeof input.threads)[number] | null>(
      (found, thread) =>
        !thread.archived && (!found || thread.lastActivityAt > found.lastActivityAt)
          ? thread
          : found,
      null,
    )?.key ??
    null;
  const terminalThreadRef =
    terminalThreadKey === null ? null : parseScopedThreadKey(terminalThreadKey);
  const toggleThreadTerminalOf = useThreadTerminalToggle(terminalThreadRef);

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
  // The overview shows the sky of the ambiance chosen for every room; a zoomed room, its own.
  const sky = {
    ambiance: zoomedRoom
      ? zoomedRoom.kind === "project"
        ? zoomedRoom.ambiance
        : DEFAULT_CODEDESK_AMBIANCE
      : AMBIANCE_IDS.includes(profile.ambiance.same)
        ? profile.ambiance.same
        : DEFAULT_CODEDESK_AMBIANCE,
    shownAt: shownTime(now, triedHour),
    festival: day.festival,
  };
  const camera = useCamera(zoomedRoom ? `room:${zoomedRoom.key}` : "overview");
  const hoveredId = targetId(hovered);
  const homeRoom = office.rooms.find((room) => room.kind === "home");
  // The keyboard reads the clock of the room shown, or of the home in the overview.
  const clockRoom = zoomedRoom ?? homeRoom;
  // The user's desk shows in the overview with the home, or zoomed into the home.
  const pcShown = zoomedRoom ? zoomedRoom.kind === "home" : homeRoom !== undefined;
  // A button that unmounts while focused never blurs, so a gone target lets hover back in.
  const focusShown =
    focused?.kind === "pet"
      ? petChoice !== null
      : focused?.kind === "pc"
        ? pcShown
        : office.rooms.some((room) =>
            focused?.kind === "thread"
              ? room.kind !== "home" && room.characters.some((c) => c.key === focused.threadKey)
              : room.key ===
                (focused?.kind === "room" ||
                focused?.kind === "clock" ||
                focused?.kind === "door" ||
                focused?.kind === "board"
                  ? focused.roomKey
                  : focused?.projectKey),
          );
  const highlighted = focusShown ? focused : hovered;
  const highlightedId = targetId(highlighted);
  const projectRooms = office.rooms.filter((room): room is ProjectRoom => room.kind === "project");

  const labelOf = (room: Room) =>
    room.kind === "home" ? gt`Home` : room.kind === "lounge" ? gt`Lounge` : room.label;

  const tellClock = (roomKey: string) => {
    if (clockOver.current !== null) clearTimeout(clockOver.current);
    setToldClock({ roomKey, until: frameClock() + CLOCK_WORDS_MS });
    clockOver.current = setTimeout(() => setToldClock(null), CLOCK_WORDS_MS);
  };

  const zoomTo = (roomKey: string | null) => {
    setZoomedKey(roomKey);
    setToldClock(null);
  };

  const showOverview = () => {
    zoomTo(null);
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

  /** A character's thread opened, or closed back to the scene when it is the one open. */
  const toggleThread = (threadKey: string) => {
    if (threadKey === selectedThreadKey) void router.navigate({ to: "/" });
    else openThread(threadKey);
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

  /** The user in the room zoomed into, walking or seated; null in the overview, home at its desk. */
  const sceneSelf = (): SelfActor | null => {
    selfActor.current =
      zoomedRoom && self !== null
        ? selfIn(selfActor.current, zoomedRoom.key, zoomedRoom.layout, zoomedRoom.kind === "home")
        : null;
    return selfActor.current;
  };

  /** A click on the bare floor of the zoomed room: the user walks there, or sits on the spot. */
  const sendSelfTo = (point: { x: number; y: number }) => {
    const walker = sceneSelf();
    if (!walker || !zoomedRoom) return;
    // The lounge's spots are its seats: those resting there or visiting it keep theirs.
    const taken = new Set(
      zoomedRoom.kind === "lounge"
        ? occupantsOf(zoomedRoom, scene.actors).map(({ seat }) => seat)
        : [],
    );
    if (sendSelf(walker, point, taken, reducedMotion)) setSelfMoves((count) => count + 1);
  };

  /** A click on the door: the user walks out through it, then all the rooms show. */
  const leaveThroughDoor = () => {
    const walker = sceneSelf();
    if (!walker || reducedMotion || !leaveSelf(walker)) {
      showOverview();
      return;
    }
    setSelfMoves((count) => count + 1);
  };

  const cuddle = () => {
    const time = frameClock();
    const pet = scenePet(time);
    if (!pet) return;
    cuddlePet(pet.actor, time, PET_LINES[pet.choice.kind].length);
    setCuddles((count) => count + 1);
    if (!reducedMotion) return;
    if (wordsOver.current !== null) clearTimeout(wordsOver.current);
    wordsOver.current = setTimeout(() => setCuddles((count) => count + 1), SPEECH_MS);
  };

  const targetOf = (point: { x: number; y: number }) => {
    const time = frameClock();
    scene.sync(wholeOffice, false, time);
    return targetAt(
      point,
      placed,
      sceneTargets(placed, scene.actors, zoomed, scenePet(time), boardShown),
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

  /**
   * Ctrl+J from the user's desk: the open thread's terminal shown or hidden, else the latest
   * thread opened with its terminal shown.
   */
  const toggleTerminal = () => {
    if (terminalThreadKey === null || terminalThreadRef === null) return;
    const shown = selectedThreadKey !== null;
    const open = selectThreadTerminalUiState(
      useTerminalUiStateStore.getState().terminalUiStateByThreadKey,
      terminalThreadRef,
    ).terminalOpen;
    // A thread not shown yet opens with its terminal shown, whatever it was left as.
    if (shown || !open) toggleThreadTerminalOf();
    if (!shown) openThread(terminalThreadKey);
  };

  const showDeskMenu = useDeskContextMenu({ toggleTerminal, newThread: startNewThread });

  const act = (target: SceneTarget | null) => {
    if (!target) return;
    if (target.kind === "pet") cuddle();
    else if (target.kind === "pc") toggleTerminal();
    else if (target.kind === "clock") tellClock(target.roomKey);
    else if (target.kind === "door") leaveThroughDoor();
    else if (target.kind === "board") openBoardOn(target.roomKey);
    else if (target.kind === "thread") toggleThread(target.threadKey);
    else if (target.kind === "room") {
      zoomTo(target.roomKey);
      setHover(null);
    } else {
      const ref = parseScopedProjectKey(target.projectKey);
      if (ref) void newThread(ref);
    }
  };

  const characters = office.rooms.flatMap((room) => (room.kind === "home" ? [] : room.characters));
  const hoveredCharacter =
    hovered?.kind === "thread"
      ? characters.find(({ key }) => key === hovered.threadKey)
      : undefined;
  const hoveredTitle =
    hovered?.kind === "clock"
      ? gt`Clock`
      : hovered?.kind === "board"
        ? gt({ context: "the board hanging on a room's wall" })`Board`
        : hovered?.kind === "door"
          ? gt`All rooms`
          : hovered?.kind === "pc"
            ? gt`Open terminal`
            : hoveredCharacter
              ? castLabel(hoveredCharacter)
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
          invalidateKey={`${signature}|${highlightedId}|${selectedThreadKey}|${now}|${zoomedRoom?.key}|${selfKey}|${pinnedOnly}|${JSON.stringify(petChoice)}|${cuddles}|${toldClock?.roomKey}:${toldClock?.until}|${dayKey}|${triedHour}|${profile.hideNames}|${sky.ambiance}|${selfMoves}`}
          step={(dtMs, reducedMotion, time) => {
            const pet = scenePet(time);
            if (pet) {
              stepPet(pet.actor, dtMs, time, reducedMotion, PET_LINES[pet.choice.kind].length);
            }
            const walker = sceneSelf();
            if (walker) stepSelf(walker, dtMs, reducedMotion);
            if (walker && isGone(walker)) showOverview();
            const living = scene.step(
              wholeOffice,
              dtMs,
              reducedMotion,
              time,
              selectedThreadKey,
              life,
            );
            return living || self !== null || pet !== null || skyMoves(sky);
          }}
          backdrop={(context, { dpr, time, reducedMotion }) =>
            paintSkyBackdrop(context, sky, dpr, reducedMotion ? 0 : time / 1000)
          }
          paint={(context, frame) => {
            scene.sync(wholeOffice, frame.reducedMotion, frame.time);
            const pet = scenePet(frame.time);
            const said = pet ? lineSaid(pet.actor, frame.time) : null;
            paintScene(context, {
              placed,
              actors: scene.actors,
              hovered: highlighted,
              selectedThreadKey,
              now: shownTime(now, triedHour),
              time: frame.time,
              reducedMotion: frame.reducedMotion,
              self,
              selfActor: sceneSelf(),
              pet,
              petWords: pet && said !== null ? messages(petLine(pet.choice.kind, said)) : null,
              clockWords:
                toldClock && frame.time < toldClock.until
                  ? { roomKey: toldClock.roomKey, text: clockTime }
                  : null,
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
                  setHover(desk && hoverAt(desk, event));
                }
                return;
              }
            }
            const target = targetOf(point);
            if (targetId(target) === hoveredId) return;
            setHover(target && hoverAt(target, event));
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
            const target = targetOf(point);
            if (target) act(target);
            else sendSelfTo(point);
          }}
          onContextMenu={(point, event) => {
            const target = targetOf(point);
            const at = { x: event.clientX, y: event.clientY };
            if (target?.kind === "thread") {
              event.preventDefault();
              void showCharacterMenu(target.threadKey, at, contextMenuSourceOf(event));
              return;
            }
            if (target?.kind === "pc") {
              event.preventDefault();
              void showDeskMenu(at, contextMenuSourceOf(event));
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
            // Over the floating windows, so a title by one is never cut by it.
            className="pointer-events-none absolute z-30 max-w-64 truncate rounded-md border bg-popover px-2 py-1 text-popover-foreground text-xs shadow-md"
            style={{
              left: hover.flip ? hover.x - 12 : hover.x + 12,
              top: hover.y + 16,
              transform: hover.flip ? "translateX(-100%)" : undefined,
            }}
          >
            {hoveredTitle}
          </div>
        ) : null}
        <CodeDeskToolbar
          zoomedKey={zoomedRoom?.key ?? null}
          onZoom={(roomKey) => {
            zoomTo(roomKey);
            setHover(null);
          }}
          pinnedOnly={pinnedOnly}
          onPinnedOnlyChange={setPinnedOnly}
          now={now}
          hint={
            !zoomed && pinnedOnly && projectRooms.length === 0 ? (
              <p className="pointer-events-auto w-fit rounded-md bg-background/80 px-2 py-1 text-muted-foreground text-xs">
                {gt`No pinned rooms yet. Right-click a room to pin it.`}
              </p>
            ) : null
          }
        />
        <ul aria-label={gt`Threads in the office`}>
          {characters.map((character) => (
            <li key={character.key}>
              <button
                type="button"
                className={KEYBOARD_CHIP}
                aria-current={character.key === selectedThreadKey ? "true" : undefined}
                onClick={() => toggleThread(character.key)}
                {...focusing({ kind: "thread", threadKey: character.key })}
              >
                {`${castLabel(character)} (${stateLabel(gt, character.state)})`}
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
        {pcShown ? (
          <button
            type="button"
            className={KEYBOARD_CHIP}
            onClick={toggleTerminal}
            {...focusing({ kind: "pc" })}
          >
            {gt`Open terminal`}
          </button>
        ) : null}
        {clockRoom ? (
          <button
            type="button"
            className={KEYBOARD_CHIP}
            aria-live="polite"
            onClick={() => {
              setTimeToldByKey(true);
              tellClock(clockRoom.key);
            }}
            {...focusing({ kind: "clock", roomKey: clockRoom.key })}
          >
            {gt`Show the time`}
            {timeToldByKey ? <span className="sr-only">{clockTime}</span> : null}
          </button>
        ) : null}
        <ul aria-label={gt`Project rooms`}>
          {projectRooms.map((room) => (
            <li key={room.key}>
              <button
                type="button"
                className={KEYBOARD_CHIP}
                onClick={() => zoomTo(room.key)}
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
              {boardShown ? (
                <button
                  type="button"
                  className={KEYBOARD_CHIP}
                  onClick={() => openBoardOn(room.key)}
                  {...focusing({ kind: "board", roomKey: room.key })}
                >
                  {gt`Open the board of ${{ project: room.label }}`}
                </button>
              ) : null}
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
