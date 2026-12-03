// What the scene keeps between renders and frames: the last office (so seats stay put and an
// unchanged office keeps its identity) and the walkers.
import { buildOffice, type Office, type OfficeInput } from "../model/office.ts";
import { stepActors, syncActors, type Actor } from "./actors.ts";
import { planTrips } from "./trips.ts";

/** What the scene shows of an office: an office with the same signature draws the same. */
const signatureOf = (office: Office) =>
  JSON.stringify(
    office.rooms.map((room) =>
      room.kind === "home"
        ? [room.key, room.lightsOn]
        : [
            room.key,
            room.lightsOn,
            room.kind === "project" ? room.label : "",
            room.overflow,
            room.characters.map(({ key, title, state, seat, look }) => [
              key,
              title,
              state,
              seat,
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
 * shown changed, so its identity only moves when the scene must redraw.
 */
export function nextOffice(
  kept: KeptOffice | null,
  input: Omit<OfficeInput, "previous">,
): KeptOffice {
  const office = buildOffice({ ...input, ...(kept ? { previous: kept.office } : {}) });
  const signature = signatureOf(office);
  return kept && kept.signature === signature ? kept : { office, signature };
}

/** The walkers, synced with each new office outside render: in frames and pointer handlers. */
export function createSceneState() {
  let synced: Office | null = null;
  const actors = new Map<string, Actor>();

  const sync = (current: Office, reducedMotion: boolean, time: number) => {
    if (synced === current) return;
    syncActors(actors, current.rooms, synced !== null && !reducedMotion, time);
    synced = current;
  };

  return {
    actors: actors as ReadonlyMap<string, Actor>,
    sync,
    /**
     * Sends idle characters to the lounge and back and walks everyone on; returns whether anyone is
     * in the office, the scene living (repainting) as long as someone is. `shownKey`: the thread
     * open in the panel, kept at its desk.
     */
    step(
      current: Office,
      dtMs: number,
      reducedMotion: boolean,
      time: number,
      shownKey: string | null,
    ) {
      sync(current, reducedMotion, time);
      if (!reducedMotion) planTrips(actors, current.rooms, time, dtMs, shownKey);
      stepActors(actors, current.rooms, dtMs, reducedMotion);
      return actors.size > 0;
    },
  };
}
