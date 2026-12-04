// Derived from OpenSpace src/room/cozy/rooms.ts, src/room/cast.ts (planRoom) and src/room/seats.ts
// (MIT, see ../NOTICE): the user's home in the middle, a room per project, the lounge.
import { DEFAULT_CODEDESK_AMBIANCE, DEFAULT_CODEDESK_HOME } from "@t3tools/contracts";

import type { CastEntry } from "./crew.ts";
import { DESK_COUNT, overviewLayout, type Point } from "./geometry.ts";
import { hashOf } from "./hash.ts";
import { HOME_LAYOUT, LOUNGE_LAYOUT, PROJECT_LAYOUT, type RoomLayout } from "./layouts.ts";
import { strangerLook } from "./look.ts";
import { characterStateOf, type CharacterState, type ThreadInput } from "./presence.ts";

export interface ProjectInput {
  /** "environmentId:projectId" */
  readonly key: string;
  readonly label: string;
}

export interface Character extends CastEntry {
  readonly key: string;
  readonly projectKey: string;
  readonly title: string;
  readonly state: CharacterState;
  /** Index into its room's `layout.seats`. */
  readonly seat: number;
}

interface RoomBase {
  readonly key: string;
  readonly layout: RoomLayout;
  /** Top-left corner of its box in the overview. */
  readonly slot: Point;
  readonly lightsOn: boolean;
}

export interface HomeRoom extends RoomBase {
  readonly kind: "home";
  /** The id of the home it is drawn as. */
  readonly home: string;
}

export interface ProjectRoom extends RoomBase {
  readonly kind: "project";
  readonly label: string;
  readonly pinned: boolean;
  /** The id of the ambiance it is drawn in. */
  readonly ambiance: string;
  /** Most recent activity first. */
  readonly characters: readonly Character[];
  /** Present threads without a desk: the room's "+N". */
  readonly overflow: number;
}

export interface LoungeRoom extends RoomBase {
  readonly kind: "lounge";
  readonly characters: readonly Character[];
  readonly overflow: number;
}

export type Room = HomeRoom | ProjectRoom | LoungeRoom;

export interface Office {
  /** Home first (the middle slot), pinned projects then the others by label, the lounge last. */
  readonly rooms: readonly Room[];
  readonly width: number;
  readonly height: number;
}

/** A desk the user dragged a thread's character to. */
export interface ChosenSeat {
  readonly roomKey: string;
  readonly seat: number;
}

export interface OfficeInput {
  readonly projects: readonly ProjectInput[];
  readonly threads: readonly ThreadInput[];
  readonly now: number;
  readonly pinnedProjectKeys?: ReadonlySet<string>;
  /** Who each thread's character is; a thread missing from it is a stranger. */
  readonly cast?: ReadonlyMap<string, CastEntry>;
  /** A project room's ambiance: its id, and where things stand, people sit and the door is. */
  readonly ambianceOf?: (projectKey: string) => {
    readonly id: string;
    readonly layout: RoomLayout;
  };
  /** The user's home: its id, and where things stand and they sit. */
  readonly home?: { readonly id: string; readonly layout: RoomLayout };
  /** By thread key: taken while free, else the thread is seated as if it had none. */
  readonly chosenSeats?: Readonly<Record<string, ChosenSeat>>;
  /** The office built last time: whoever was seated keeps their seat. */
  readonly previous?: Office;
}

const HOME_KEY = "home";
const DEFAULT_PROJECT_AMBIANCE = { id: DEFAULT_CODEDESK_AMBIANCE, layout: PROJECT_LAYOUT };
export const LOUNGE_KEY = "lounge";

/** Who gets a desk first: those waiting on the user, then those at work, then the rest. */
const ADMISSION_RANK: Readonly<Record<CharacterState, number>> = {
  permission: 0,
  question: 0,
  error: 0,
  working: 1,
  finished: 2,
  idle: 3,
  sleeping: 4,
  resting: 0,
};

interface Present {
  readonly thread: ThreadInput;
  readonly state: CharacterState;
}

const byRecentActivity = (a: Present, b: Present) =>
  b.thread.lastActivityAt - a.thread.lastActivityAt || a.thread.key.localeCompare(b.thread.key);

/**
 * Seats as many as the room has, by admission rank and keeping whoever already sat there. A chosen
 * seat comes first unless another admitted thread sat there; then those seated keep their seat and
 * newcomers take their preferred seat, or the next free one after it.
 */
function seatRoom(
  present: readonly Present[],
  seatCount: number,
  previousSeats: ReadonlyMap<string, number>,
  chosenSeatOf: (threadKey: string) => number | undefined,
  castOf: (threadKey: string) => CastEntry,
): { characters: Character[]; overflow: number } {
  const admitted = [...present]
    .sort(
      (a, b) =>
        ADMISSION_RANK[a.state] - ADMISSION_RANK[b.state] ||
        Number(previousSeats.has(b.thread.key)) - Number(previousSeats.has(a.thread.key)) ||
        byRecentActivity(a, b),
    )
    .slice(0, seatCount);
  const seats = new Map<string, number>();
  const taken = new Set<number>();
  const take = (key: string, seat: number | undefined) => {
    if (seat === undefined || seat >= seatCount || taken.has(seat)) return;
    seats.set(key, seat);
    taken.add(seat);
  };
  for (const { thread } of admitted) {
    const seat = chosenSeatOf(thread.key);
    const heldByAnother = admitted.some(
      (other) => other.thread.key !== thread.key && previousSeats.get(other.thread.key) === seat,
    );
    if (!heldByAnother) take(thread.key, seat);
  }
  for (const { thread } of admitted) {
    if (!seats.has(thread.key)) take(thread.key, previousSeats.get(thread.key));
  }
  for (const { thread } of [...admitted].sort(byRecentActivity)) {
    if (seats.has(thread.key)) continue;
    let seat = hashOf(thread.key) % seatCount;
    while (taken.has(seat)) seat = (seat + 1) % seatCount;
    take(thread.key, seat);
  }
  const characters = [...admitted].sort(byRecentActivity).map(({ thread, state }) => ({
    ...castOf(thread.key),
    key: thread.key,
    projectKey: thread.projectKey,
    title: thread.title,
    state,
    seat: seats.get(thread.key) ?? 0,
  }));
  return { characters, overflow: present.length - admitted.length };
}

const seatsIn = (room: Room | undefined): ReadonlyMap<string, number> =>
  new Map(
    room && room.kind !== "home"
      ? room.characters.map(({ key, seat }) => [key, seat] as const)
      : [],
  );

/** Where project rooms go in the overview: pinned ones first, each group by label. */
const byPlace = (a: ProjectRoom, b: ProjectRoom) =>
  Number(b.pinned) - Number(a.pinned) ||
  a.label.localeCompare(b.label) ||
  a.key.localeCompare(b.key);

/** The rooms in overview slots, in order: the first one in the middle. */
function laidOut(rooms: readonly Room[]): Office {
  const layout = overviewLayout(rooms.length);
  return {
    rooms: rooms.map((room, index) => ({ ...room, slot: layout.slots[index] ?? { x: 0, y: 0 } })),
    width: layout.width,
    height: layout.height,
  };
}

export function buildOffice(input: OfficeInput): Office {
  const pinned = input.pinnedProjectKeys ?? new Set<string>();
  const castOf = (threadKey: string): CastEntry =>
    input.cast?.get(threadKey) ?? { look: strangerLook(threadKey) };
  const previousRooms = new Map(input.previous?.rooms.map((room) => [room.key, room]));
  const present = input.threads.flatMap((thread): Present[] => {
    const state = characterStateOf(thread, input.now);
    return state === null ? [] : [{ thread, state }];
  });
  const resting = present.filter(({ state }) => state === "resting");
  const atWork = present.filter(({ state }) => state !== "resting");
  const noSlot = { x: 0, y: 0 };

  const projects = input.projects.filter(
    ({ key }) => pinned.has(key) || present.some(({ thread }) => thread.projectKey === key),
  );

  const home: HomeRoom = {
    kind: "home",
    key: HOME_KEY,
    home: input.home?.id ?? DEFAULT_CODEDESK_HOME,
    layout: input.home?.layout ?? HOME_LAYOUT,
    slot: noSlot,
    lightsOn: true,
  };
  const projectRooms = projects.map((project): ProjectRoom => {
    const own = atWork.filter(({ thread }) => thread.projectKey === project.key);
    const chosenSeatOf = (threadKey: string) => {
      const chosen = input.chosenSeats?.[threadKey];
      return chosen?.roomKey === project.key ? chosen.seat : undefined;
    };
    const seated = seatRoom(
      own,
      DESK_COUNT,
      seatsIn(previousRooms.get(project.key)),
      chosenSeatOf,
      castOf,
    );
    const ambiance = input.ambianceOf?.(project.key) ?? DEFAULT_PROJECT_AMBIANCE;
    return {
      kind: "project",
      key: project.key,
      label: project.label,
      pinned: pinned.has(project.key),
      ambiance: ambiance.id,
      layout: ambiance.layout,
      slot: noSlot,
      lightsOn: own.length > 0,
      ...seated,
    };
  });
  const lounge = seatRoom(
    resting,
    LOUNGE_LAYOUT.seats.length,
    seatsIn(previousRooms.get(LOUNGE_KEY)),
    () => undefined,
    castOf,
  );
  const loungeRoom: LoungeRoom = {
    kind: "lounge",
    key: LOUNGE_KEY,
    layout: LOUNGE_LAYOUT,
    slot: noSlot,
    lightsOn: resting.length > 0,
    ...lounge,
  };
  return laidOut([home, ...projectRooms.toSorted(byPlace), loungeRoom]);
}

/** The office as shown: with `pinnedOnly`, its pinned project rooms only, laid out again. */
/** The office with `rooms` back in their places: rooms gone from it while someone walks out. */
export function withDeparting(office: Office, rooms: readonly ProjectRoom[]): Office {
  if (rooms.length === 0) return office;
  const projects = office.rooms.filter((room): room is ProjectRoom => room.kind === "project");
  const others = office.rooms.filter((room) => room.kind !== "project");
  const [home, ...rest] = others;
  return laidOut([...(home ? [home] : []), ...[...projects, ...rooms].toSorted(byPlace), ...rest]);
}

export function shownOffice(office: Office, pinnedOnly: boolean): Office {
  if (!pinnedOnly) return office;
  return laidOut(office.rooms.filter((room) => room.kind !== "project" || room.pinned));
}
