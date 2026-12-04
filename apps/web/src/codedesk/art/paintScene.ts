// One frame of the scene: each room's cached layers, its clock, the screens of occupied desks, then
// its pieces and people in depth order (visitors too), the bubbles over their heads, their name
// tags and the plate under it.
import type { Look } from "@t3tools/contracts";

import type { FestiveDay } from "../model/festivals.ts";
import { TILE_UNITS } from "../model/floor.ts";
import { feetOf, iso, type Point } from "../model/geometry.ts";
import { hashOf } from "../model/hash.ts";
import { isCuddled, petFrame } from "../model/pet.ts";
import type { Character, Room } from "../model/office.ts";
import { sleepsDeeply } from "../model/sleep.ts";
import { isAway, isWalking, type Actor } from "../scene/actors.ts";
import {
  OVERFLOW,
  PLATE,
  PLUS,
  ROOM_OUTLINE,
  feetIn,
  occupantsOf,
  petFeetIn,
  type PlacedRoom,
  type SceneTarget,
} from "../scene/layout.ts";
import type { ScenePet } from "../scene/pet.ts";
import type { Visitor } from "../scene/visitors.ts";
import { clockBubbleAnchor, clockHands, minuteOfDay, paintClockOutline } from "./clock.ts";
import {
  cozyDepth,
  mug,
  paintCode,
  paintIdleScreen,
  paintOutline,
  paintPcOutline,
  paintStandby,
  paintSteam,
} from "./decor.ts";
import { deskTreat, paintTreat } from "./festive.ts";
import { festiveLook, wornLook } from "./festiveLook.ts";
import { cozyTimeOf } from "./light.ts";
import { clearTaken, fitText, paintNameTag, paintSpeech } from "./nameTag.ts";
import { OFFICE_PALETTE as C } from "./palettes/office.ts";
import { headOffsetOf, type Pose } from "./people-hd/sprite.ts";
import {
  figureHeight,
  paintCharacter,
  paintMarker,
  poseOf,
  sleepOf,
  type Highlight,
  type Motion,
} from "./people.ts";
import { paintHearts, paintPet, petTop } from "./pets-hd/sprite.ts";
import { designOfHome, type Call } from "./home/index.ts";
import { ambianceOf, roomArt } from "./roomArt.ts";
import { paintSleeperExtras, recliningSeats } from "./sleeper.ts";
import { paintVisitor, paintVisitorChat, paintVisitorTag, visitorDepth } from "./visitorArt.ts";

export interface SceneView {
  readonly placed: readonly PlacedRoom[];
  readonly actors: ReadonlyMap<string, Actor>;
  readonly hovered: SceneTarget | null;
  readonly selectedThreadKey: string | null;
  readonly now: number;
  /** The frame's time, for the typing hands, the idle life and the steam. */
  readonly time: number;
  readonly reducedMotion: boolean;
  /** The user's own character, at their desk at home. */
  readonly self: Look | null;
  /** The user's pet, at home. */
  readonly pet: ScenePet | null;
  /** What the pet says while it speaks, in the user's language. */
  readonly petWords: string | null;
  /** The time a clicked clock tells, over the clock of the room it is in. */
  readonly clockWords: { readonly roomKey: string; readonly text: string } | null;
  /** Who is in the video call on the user's screen at home (callOf). */
  readonly call: Call;
  /** Each room's name on its plate. */
  readonly labelOf: (room: Room) => string;
  /** The festival the rooms are dressed for, and who it is for. */
  readonly day: FestiveDay;
  /** The team members dropping by the project rooms. */
  readonly visitors: ReadonlyMap<string, Visitor>;
  /** Name tags only on the character under the pointer. */
  readonly hideNames: boolean;
}

const PLATE_FONT = "bold 8px ui-sans-serif, system-ui, sans-serif";

function paintPlate(
  context: CanvasRenderingContext2D,
  room: Room,
  label: string,
  hovered: SceneTarget | null,
) {
  context.font = PLATE_FONT;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const ground = room.lightsOn ? C.plate : C.plateDim;
  const middle = PLATE.y + PLATE.height / 2 + 0.5;
  context.fillStyle = ground;
  context.fillRect(PLATE.x, PLATE.y, PLATE.width, PLATE.height);
  context.fillStyle = C.plateText;
  const { text } = fitText(context, label, PLATE.width - 8);
  context.fillText(text, PLATE.x + PLATE.width / 2, middle);
  if (room.kind === "home") return;
  if (room.kind === "project") {
    const lit =
      hovered?.kind === "newThread" &&
      hovered.projectKey === room.key &&
      hovered.seat === undefined;
    context.fillStyle = lit ? C.plateHover : ground;
    context.fillRect(PLUS.x, PLUS.y, PLUS.width, PLUS.height);
    context.fillStyle = lit ? C.outline : C.plateText;
    context.fillText("+", PLUS.x + PLUS.width / 2, middle);
  }
  if (room.overflow > 0) {
    const text = `+${room.overflow}`;
    const width = Math.max(OVERFLOW.width, Math.ceil(context.measureText(text).width) + 6);
    const x = room.kind === "project" ? OVERFLOW.x : PLUS.x;
    context.fillStyle = ground;
    context.fillRect(x, OVERFLOW.y, width, OVERFLOW.height);
    context.fillStyle = C.plateText;
    context.fillText(text, x + width / 2, middle);
  }
}

function strokeRoom(context: CanvasRenderingContext2D) {
  context.beginPath();
  for (const [index, point] of ROOM_OUTLINE.entries()) {
    if (index === 0) context.moveTo(point.x, point.y);
    else context.lineTo(point.x, point.y);
  }
  context.closePath();
  context.strokeStyle = C.hover;
  context.lineWidth = 1;
  context.stroke();
}

/** What is drawn over a character once everyone is: its bubble, its sleeper's extras, its tag. */
interface Overhead {
  readonly character: Character;
  readonly feet: Point;
  readonly motion: Motion;
  readonly pose: Pose;
  readonly walking: boolean;
}

interface Figure {
  readonly depth: number;
  readonly canvas?: HTMLCanvasElement;
  readonly paint?: () => void;
}

const NO_FIGURES: readonly Figure[] = [];

/** On a birthday, a cake on the desk of whoever it is for, and on the user's desk at home. */
function treats(context: CanvasRenderingContext2D, room: Room, view: SceneView) {
  const { day } = view;
  if (day.festival !== "birthday") return NO_FIGURES;
  if (room.kind === "home") {
    if (!day.selfGuest || view.self === null) return NO_FIGURES;
    const { u, v, z } = designOfHome(room.home).treat;
    const at = iso(u, v, z);
    return [{ depth: cozyDepth(u, v), paint: () => paintTreat(context, at) }];
  }
  if (room.kind !== "project") return NO_FIGURES;
  return room.characters.flatMap((character): Figure[] => {
    const desk = room.layout.desks[character.seat];
    if (!desk || character.memberId === undefined || !day.guests.has(character.memberId)) {
      return [];
    }
    const { at, depth } = deskTreat(desk);
    return [{ depth, paint: () => paintTreat(context, at) }];
  });
}

function paintRoom(context: CanvasRenderingContext2D, entry: PlacedRoom, view: SceneView) {
  const { room } = entry;
  const { actors, hovered, selectedThreadKey, now } = view;
  const occupants = occupantsOf(room, actors);
  // Visitors light the lounge even when no thread rests there.
  const lit = room.lightsOn || occupants.length === 0 ? room : { ...room, lightsOn: true };
  const mood = cozyTimeOf(new Date(now).getHours());
  const art = roomArt(lit, mood, view.day.festival);
  context.save();
  context.translate(entry.at.x, entry.at.y);
  context.drawImage(art.back, 0, 0);
  context.drawImage(clockHands(art.clock, minuteOfDay(now)), 0, 0);
  const call = room.kind === "home" ? view.call : undefined;
  art.motion?.(context, view.time, view.reducedMotion, call);
  const characters = room.kind === "home" ? [] : room.characters;
  if (room.kind === "project") {
    const steaming = !view.reducedMotion && ambianceOf(room).deskStyle.backThing === mug;
    for (const character of characters) {
      const desk = room.layout.desks[character.seat];
      const actor = actors.get(character.key);
      if (!desk || (actor && (isWalking(actor) || isAway(actor)))) continue;
      const seed = hashOf(character.key);
      if (character.state === "sleeping" || character.state === "resting") {
        paintStandby(context, desk, view.time + seed, view.reducedMotion);
      } else if (desk.kind === "back") {
        if (character.state === "working") paintCode(context, desk);
        else paintIdleScreen(context, desk);
      }
      if (steaming && desk.kind === "back") paintSteam(context, desk, view.time + (seed % 2000));
    }
  }
  const reclining = recliningSeats(room, actors, view.time, view.reducedMotion);
  const figures: Figure[] = [];
  for (const piece of art.pieces) {
    if (piece.seat === undefined || !reclining?.has(piece.seat)) figures.push(piece);
  }
  if (reclining) {
    for (const seat of reclining) {
      const chair = art.reclined(seat);
      if (chair) figures.push(chair);
    }
  }
  figures.push(...treats(context, room, view));
  const origin = { room, at: { x: 0, y: 0 } };
  const overheads: Overhead[] = [];
  for (const { character, seat: seatIndex, actor } of occupants) {
    const walking = actor !== undefined && isWalking(actor);
    const seat = room.layout.seats[seatIndex];
    const depth = walking
      ? cozyDepth(actor.x * TILE_UNITS, actor.y * TILE_UNITS)
      : cozyDepth(seat?.u ?? 0, seat?.v ?? 0);
    const feet = feetIn(origin, seatIndex, actor);
    const motion: Motion = {
      direction: actor?.direction ?? seat?.direction ?? "down-right",
      walked: walking ? actor.walked : null,
      time: view.time,
      key: character.key,
      since: actor?.stateSince ?? Number.NEGATIVE_INFINITY,
      reducedMotion: view.reducedMotion,
    };
    const pose = poseOf(character.state, motion);
    overheads.push({ character, feet, motion, pose, walking });
    const highlight: Highlight =
      hovered?.kind === "thread" && hovered.threadKey === character.key
        ? "hover"
        : character.key === selectedThreadKey
          ? "selected"
          : "none";
    figures.push({
      depth,
      paint: () =>
        paintCharacter(context, { look: wornLook(character, view.day) }, pose, feet, highlight),
    });
  }
  const guests: Visitor[] = [];
  for (const visitor of view.visitors.values()) {
    if (visitor.roomKey !== room.key) continue;
    guests.push(visitor);
    figures.push({
      depth: visitorDepth(visitor),
      paint: () =>
        paintVisitor(context, visitor, wornLook(visitor, view.day), view.time, view.reducedMotion),
    });
  }
  const desk = room.kind === "home" ? room.layout.spots[0] : undefined;
  const self = view.self;
  if (desk && self) {
    const pose = poseOf("idle", {
      direction: desk.direction,
      walked: null,
      time: view.time,
      key: "self",
      since: Number.NEGATIVE_INFINITY,
      reducedMotion: view.reducedMotion,
    });
    figures.push({
      depth: cozyDepth(desk.u, desk.v),
      paint: () =>
        paintCharacter(
          context,
          { look: festiveLook(self, view.day.festival, view.day.selfGuest) },
          pose,
          feetOf(desk),
        ),
    });
  }
  const pet = room.kind === "home" ? view.pet : null;
  const petFeet = pet && petFeetIn({ x: 0, y: 0 }, pet.actor);
  if (pet && petFeet) {
    const { actor, choice } = pet;
    const pose = {
      activity: actor.activity,
      frame: view.reducedMotion ? 0 : petFrame(actor.activity, view.time),
      cuddled: isCuddled(actor.hearts, view.time),
      left: actor.direction === "down-left" || actor.direction === "up-left",
    } as const;
    figures.push({
      depth: cozyDepth(actor.x * TILE_UNITS, actor.y * TILE_UNITS),
      paint: () => paintPet(context, choice, pose, petFeet),
    });
  }
  figures.sort((a, b) => a.depth - b.depth);
  for (const figure of figures) {
    if (figure.canvas) context.drawImage(figure.canvas, 0, 0);
    else figure.paint?.();
  }
  clearTaken();
  const night = mood === "night";
  for (const { character, feet, motion, pose, walking } of overheads) {
    const look = wornLook(character, view.day);
    const height = figureHeight(look, walking ? "walk" : "sit");
    const sleep = sleepOf(character.state, motion);
    if (sleep) {
      const deep = night && sleepsDeeply(motion.since, motion.time, motion.reducedMotion);
      paintSleeperExtras(context, { key: character.key, look, height }, sleep, pose, feet, deep);
    }
    const head = headOffsetOf(pose);
    const over = { x: feet.x + head.x, y: feet.y };
    paintMarker(context, character.state, over, feet.y - height + head.y, motion);
  }
  for (const visitor of guests) {
    const look = wornLook(visitor, view.day);
    paintVisitorChat(context, visitor, look, view.time, view.reducedMotion);
  }
  // The tags give way to the bubbles, which say what calls on the user; top of the screen first.
  let pointed: (typeof overheads)[number] | undefined;
  if (!view.hideNames) overheads.sort((a, b) => a.feet.y - b.feet.y);
  for (const overhead of overheads) {
    if (hovered?.kind === "thread" && hovered.threadKey === overhead.character.key) {
      pointed = overhead;
    } else if (!view.hideNames) {
      paintNameTag(
        context,
        overhead.character.name || overhead.character.title,
        overhead.feet,
        false,
      );
    }
  }
  if (!view.hideNames) {
    for (const visitor of guests) paintVisitorTag(context, visitor);
  }
  if (pointed) {
    paintNameTag(context, pointed.character.name || pointed.character.title, pointed.feet, true);
  }
  if (pet && petFeet) {
    const head = petFeet.y - petTop(pet.choice);
    if (!view.reducedMotion) paintHearts(context, pet.actor.hearts, view.time, petFeet.x, head);
    if (view.petWords) paintSpeech(context, view.petWords, { x: petFeet.x, y: head });
  }
  const hoveredDesk =
    room.kind === "project" &&
    hovered?.kind === "newThread" &&
    hovered.projectKey === room.key &&
    hovered.seat !== undefined &&
    view.placed.length === 1
      ? room.layout.desks[hovered.seat]
      : undefined;
  if (hoveredDesk) paintPcOutline(context, hoveredDesk, ambianceOf(room).deskStyle);
  if (hovered?.kind === "pc" && room.kind === "home") {
    const { pc } = designOfHome(room.home);
    paintOutline(context, pc, pc);
  }
  if (hovered?.kind === "clock" && hovered.roomKey === room.key) {
    paintClockOutline(context, art.clock);
  }
  if (view.clockWords?.roomKey === room.key) {
    paintSpeech(context, view.clockWords.text, clockBubbleAnchor(art.clock));
  }
  if (hovered?.kind === "room" && hovered.roomKey === room.key) strokeRoom(context);
  paintPlate(context, room, view.labelOf(room), hovered);
  context.restore();
}

export function paintScene(context: CanvasRenderingContext2D, view: SceneView) {
  for (const entry of view.placed) paintRoom(context, entry, view);
}
