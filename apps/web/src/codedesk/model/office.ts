// Derived from OpenSpace src/room/cozy/rooms.ts, src/room/cast.ts (planRoom) and src/room/seats.ts
// (MIT, see ../NOTICE): the user's home in the middle, a room per project, the lounge.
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
}

export interface ProjectRoom extends RoomBase {
  readonly kind: "project";
  readonly label: string;
  readonly pinned: boolean;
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
  /** Home first (the middle slot), projects by label, the lounge last. */
  readonly rooms: readonly Room[];
  readonly width: number;
  readonly height: number;
}

export interface OfficeInput {
  readonly projects: readonly ProjectInput[];
  readonly threads: readonly ThreadInput[];
  readonly now: number;
  readonly pinnedProjectKeys?: ReadonlySet<string>;
  /** Who each thread's character is; a thread missing from it is a stranger. */
  readonly cast?: ReadonlyMap<string, CastEntry>;
  /** The office built last time: whoever was seated keeps their seat. */
  readonly previous?: Office;
}

const HOME_KEY = "home";
const LOUNGE_KEY = "lounge";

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
 * Seats as many as the room has, by admission rank and keeping whoever already sat there. Those
 * seated keep their seat; newcomers take their preferred seat, or the next free one after it.
 */
function seatRoom(
  present: readonly Present[],
  seatCount: number,
  previousSeats: ReadonlyMap<string, number>,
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
  for (const { thread } of admitted) {
    const seat = previousSeats.get(thread.key);
    if (seat === undefined || seat >= seatCount || taken.has(seat)) continue;
    seats.set(thread.key, seat);
    taken.add(seat);
  }
  for (const { thread } of [...admitted].sort(byRecentActivity)) {
    if (seats.has(thread.key)) continue;
    let seat = hashOf(thread.key) % seatCount;
    while (taken.has(seat)) seat = (seat + 1) % seatCount;
    seats.set(thread.key, seat);
    taken.add(seat);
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

  const projects = input.projects
    .filter(({ key }) => pinned.has(key) || present.some(({ thread }) => thread.projectKey === key))
    .toSorted((a, b) => a.label.localeCompare(b.label) || a.key.localeCompare(b.key));
  const layout = overviewLayout(projects.length + 2);
  const slotAt = (index: number): Point => layout.slots[index] ?? { x: 0, y: 0 };

  const home: HomeRoom = {
    kind: "home",
    key: HOME_KEY,
    layout: HOME_LAYOUT,
    slot: slotAt(0),
    lightsOn: true,
  };
  const projectRooms = projects.map((project, index): ProjectRoom => {
    const own = atWork.filter(({ thread }) => thread.projectKey === project.key);
    const seated = seatRoom(own, DESK_COUNT, seatsIn(previousRooms.get(project.key)), castOf);
    return {
      kind: "project",
      key: project.key,
      label: project.label,
      pinned: pinned.has(project.key),
      layout: PROJECT_LAYOUT,
      slot: slotAt(index + 1),
      lightsOn: own.length > 0,
      ...seated,
    };
  });
  const lounge = seatRoom(
    resting,
    LOUNGE_LAYOUT.seats.length,
    seatsIn(previousRooms.get(LOUNGE_KEY)),
    castOf,
  );
  const loungeRoom: LoungeRoom = {
    kind: "lounge",
    key: LOUNGE_KEY,
    layout: LOUNGE_LAYOUT,
    slot: slotAt(projects.length + 1),
    lightsOn: resting.length > 0,
    ...lounge,
  };
  return {
    rooms: [home, ...projectRooms, loungeRoom],
    width: layout.width,
    height: layout.height,
  };
}
