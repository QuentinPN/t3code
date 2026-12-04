// What the scene keeps between renders and frames: the last office (so seats stay put and an
// unchanged office keeps its identity) and the walkers.
import {
  buildOffice,
  withDeparting,
  type Office,
  type OfficeInput,
  type ProjectRoom,
} from "../model/office.ts";
import { stepActors, syncActors, type Actor } from "./actors.ts";
import { planTrips } from "./trips.ts";
import { stepVisitors, type OfficeLife, type Visitor } from "./visitors.ts";

/** What the scene shows of an office: an office with the same signature draws the same. */
const signatureOf = (office: Office) =>
  JSON.stringify(
    office.rooms.map((room) =>
      room.kind === "home"
        ? [room.key, room.lightsOn, room.home]
        : [
            room.key,
            room.lightsOn,
            room.kind === "project" ? [room.label, room.pinned, room.ambiance] : "",
            room.overflow,
            room.characters.map(({ key, title, state, seat, name, look }) => [
              key,
              title,
              state,
              seat,
              name,
              look,
            ]),
          ],
    ),
  );

export interface KeptOffice {
  readonly office: Office;
  readonly signature: string;
}

/**
 * The office for `input`, built on the kept one so seats stay put; the kept one itself while nothing
 * shown changed, so its identity only moves when the scene must redraw. A project room it loses
 * stays, emptied and in its place, while `occupied` (the scene's) says someone is still in it:
 * its last characters walk out before it goes.
 */
export function nextOffice(
  kept: KeptOffice | null,
  input: Omit<OfficeInput, "previous">,
  occupied: ReadonlySet<string> = new Set(),
): KeptOffice {
  const built = buildOffice({ ...input, ...(kept ? { previous: kept.office } : {}) });
  const departing = (kept?.office.rooms ?? []).flatMap((room): ProjectRoom[] =>
    room.kind === "project" &&
    occupied.has(room.key) &&
    !built.rooms.some(({ key }) => key === room.key)
      ? [{ ...room, characters: [], overflow: 0 }]
      : [],
  );
  const office = withDeparting(built, departing);
  const signature = signatureOf(office);
  return kept && kept.signature === signature ? kept : { office, signature };
}

/**
 * The walkers, synced with each new office outside render: in frames and pointer handlers. The
 * rooms someone stands in are a store of their own: a room the office lost goes once its last
 * walker is out.
 */
export function createSceneState() {
  let synced: Office | null = null;
  const actors = new Map<string, Actor>();
  const visitors = new Map<string, Visitor>();
  let occupied: ReadonlySet<string> = new Set();
  const listeners = new Set<() => void>();

  const noteOccupied = () => {
    const now = new Set<string>();
    for (const actor of actors.values()) {
      now.add(actor.roomKey);
      if (actor.via !== null) now.add(actor.via);
    }
    if (now.size === occupied.size && [...now].every((key) => occupied.has(key))) return;
    occupied = now;
    for (const listener of listeners) listener();
  };

  const sync = (current: Office, reducedMotion: boolean, time: number) => {
    if (synced === current) return;
    syncActors(actors, current.rooms, synced !== null && !reducedMotion, time);
    synced = current;
    noteOccupied();
  };

  return {
    actors: actors as ReadonlyMap<string, Actor>,
    visitors: visitors as ReadonlyMap<string, Visitor>,
    sync,
    occupied: () => occupied,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /**
     * Sends idle characters to the lounge and back, lets free members of the team drop by
     * (`life`) and walks everyone on; returns whether anyone is in the office, the scene living
     * (repainting) as long as someone is. `shownKey`: the thread open in the panel, kept at its
     * desk.
     */
    step(
      current: Office,
      dtMs: number,
      reducedMotion: boolean,
      time: number,
      shownKey: string | null,
      life: OfficeLife,
    ) {
      sync(current, reducedMotion, time);
      if (!reducedMotion) planTrips(actors, current.rooms, time, dtMs, shownKey);
      stepActors(actors, current.rooms, dtMs, reducedMotion);
      stepVisitors(visitors, current.rooms, actors, life, time, dtMs, reducedMotion);
      noteOccupied();
      return actors.size > 0 || visitors.size > 0;
    },
  };
}
