// One frame of the scene: each room's cached layers, its clock, the screens of occupied desks, then
// its pieces and people in depth order, the markers over their heads and the plate under it.
import type { Look } from "@t3tools/contracts";

import { TILE_UNITS } from "../model/floor.ts";
import { feetOf, type Point } from "../model/geometry.ts";
import { hashOf } from "../model/hash.ts";
import { isCuddled, petFrame } from "../model/pet.ts";
import type { Character, Room } from "../model/office.ts";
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
import { clockHands, minuteOfDay } from "./clock.ts";
import {
  cozyDepth,
  mug,
  paintCode,
  paintIdleScreen,
  paintPcOutline,
  paintStandby,
  paintSteam,
} from "./decor.ts";
import { cozyTimeOf } from "./light.ts";
import { OFFICE_PALETTE as C } from "./palettes/office.ts";
import { headOffsetOf, type Pose } from "./people-hd/sprite.ts";
import {
  figureHeight,
  paintCharacter,
  paintMarker,
  paintSnot,
  poseOf,
  sleepOf,
  type Highlight,
  type Motion,
} from "./people.ts";
import { paintHearts, paintPet, petTop } from "./pets-hd/sprite.ts";
import type { Call } from "./home/index.ts";
import { ambianceOf, roomArt } from "./roomArt.ts";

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
  /** Who is in the video call on the user's screen at home (callOf). */
  readonly call: Call;
  /** Each room's name on its plate. */
  readonly labelOf: (room: Room) => string;
}

const PLATE_FONT = "bold 8px ui-sans-serif, system-ui, sans-serif";
const FITTED_LIMIT = 64;
const fitted = new Map<string, string>();

/** A label cut to fit the plate, measured once. */
function fit(context: CanvasRenderingContext2D, label: string) {
  let text = fitted.get(label);
  if (text === undefined) {
    const room = PLATE.width - 8;
    text = label;
    if (context.measureText(text).width > room) {
      while (text.length > 1 && context.measureText(`${text}…`).width > room) {
        text = text.slice(0, -1);
      }
      text = `${text.trimEnd()}…`;
    }
    if (fitted.size >= FITTED_LIMIT) fitted.clear();
    fitted.set(label, text);
  }
  return text;
}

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
  context.fillText(fit(context, label), PLATE.x + PLATE.width / 2, middle);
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

/** What is drawn over a character once everyone is: its marker, its snot bubble. */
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

function paintRoom(context: CanvasRenderingContext2D, entry: PlacedRoom, view: SceneView) {
  const { room } = entry;
  const { actors, hovered, selectedThreadKey, now } = view;
  const occupants = occupantsOf(room, actors);
  // Visitors light the lounge even when no thread rests there.
  const lit = room.lightsOn || occupants.length === 0 ? room : { ...room, lightsOn: true };
  const art = roomArt(lit, cozyTimeOf(new Date(now).getHours()));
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
  const figures: Figure[] = art.pieces.map(({ depth, canvas }) => ({ depth, canvas }));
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
      paint: () => paintCharacter(context, character, pose, feet, highlight),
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
      paint: () => paintCharacter(context, { look: self }, pose, feetOf(desk)),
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
  for (const { character, feet, motion, pose, walking } of overheads) {
    const snot = sleepOf(character.state, motion)?.snot;
    if (snot) paintSnot(context, snot, pose, feet);
    const height = figureHeight(character.look, walking ? "walk" : "sit");
    const head = headOffsetOf(pose);
    const over = { x: feet.x + head.x, y: feet.y };
    paintMarker(context, character.state, over, feet.y - height + head.y, motion);
  }
  if (pet && petFeet && !view.reducedMotion) {
    paintHearts(context, pet.actor.hearts, view.time, petFeet.x, petFeet.y - petTop(pet.choice));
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
  if (hovered?.kind === "room" && hovered.roomKey === room.key) strokeRoom(context);
  paintPlate(context, room, view.labelOf(room), hovered);
  context.restore();
}

export function paintScene(context: CanvasRenderingContext2D, view: SceneView) {
  for (const entry of view.placed) paintRoom(context, entry, view);
}
