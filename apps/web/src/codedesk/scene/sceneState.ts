// What the scene keeps between renders and frames: the last office (so seats stay put and an
// unchanged office keeps its identity) and the walkers.
import { buildOffice, type Office, type OfficeInput } from "../model/office.ts";
import { typingStep } from "../art/people.ts";
import { isWalking, stepActors, syncActors, type Actor } from "./actors.ts";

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

/** The hands of everyone typing at their desk, one digit each: "" when nobody types. */
function typingFrame(office: Office, time: number, reducedMotion: boolean) {
  let frame = "";
  for (const room of office.rooms) {
    if (room.kind === "home") continue;
    for (const { key, state } of room.characters) {
      if (state === "working") frame += typingStep(key, time, reducedMotion);
    }
  }
  return frame;
}

/** The walkers, synced with each new office outside render: in frames and pointer handlers. */
export function createSceneState() {
  let synced: Office | null = null;
  const actors = new Map<string, Actor>();
  let typed: string | null = null;

  const sync = (current: Office, reducedMotion: boolean) => {
    if (synced === current) return;
    syncActors(actors, current.rooms, synced !== null && !reducedMotion);
    synced = current;
  };

  return {
    actors: actors as ReadonlyMap<string, Actor>,
    sync,
    /**
     * Walks everyone on. Animating while someone walks or types (never with reduced motion); dirty
     * only when a walker moved or a typing hand changed, so typing alone repaints a few times a second.
     */
    step(current: Office, dtMs: number, reducedMotion: boolean, time: number) {
      sync(current, reducedMotion);
      let moved = false;
      for (const actor of actors.values()) moved ||= isWalking(actor);
      const walking = stepActors(actors, current.rooms, dtMs, reducedMotion);
      const frame = typingFrame(current, time, reducedMotion);
      const typedAnew = frame !== typed;
      typed = frame;
      return {
        animating: !reducedMotion && (walking || frame !== ""),
        dirty: moved || typedAnew,
      };
    },
  };
}
