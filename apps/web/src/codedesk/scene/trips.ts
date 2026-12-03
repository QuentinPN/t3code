// Who goes to sit in the lounge, and when they come back: an idle character, on its own seeded
// rhythm, while fewer than MAX_VISITORS are there and a seat is free. Anything that calls on it
// (its thread works or waits on the user, the user opens it) sends it straight back. Pure but for
// the actors it moves.
import { hashOf } from "../model/hash.ts";
import { tripStartsBetween, tripStayMs } from "../model/idle.ts";
import type { Character, LoungeRoom, Room } from "../model/office.ts";
import { endTrip, isWalking, startTrip, type Actor } from "./actors.ts";

const MAX_VISITORS = 2;

const takenByResting = (lounge: LoungeRoom, seat: number) =>
  lounge.characters.some((character) => character.seat === seat);

/** A lounge seat nobody sits on or heads for, from one seeded by `key`; null when all are taken. */
function freeLoungeSeat(lounge: LoungeRoom, actors: ReadonlyMap<string, Actor>, key: string) {
  const count = lounge.layout.seats.length;
  const first = hashOf(key) % count;
  for (let offset = 0; offset < count; offset++) {
    const seat = (first + offset) % count;
    if (takenByResting(lounge, seat)) continue;
    let visited = false;
    for (const actor of actors.values()) visited ||= actor.trip?.loungeSeat === seat;
    if (!visited) return seat;
  }
  return null;
}

/**
 * Starts the trips due between `time - dtMs` and `time`, counts down the stays, and ends the trips
 * of those called back. `shownKey`: the thread open in the panel, which stays at its desk.
 */
export function planTrips(
  actors: ReadonlyMap<string, Actor>,
  rooms: readonly Room[],
  time: number,
  dtMs: number,
  shownKey: string | null,
) {
  const lounge = rooms.find((room): room is LoungeRoom => room.kind === "lounge");
  if (!lounge) return;
  let visitors = 0;
  for (const actor of actors.values()) if (actor.trip) visitors++;
  const free = (character: Character) => character.state === "idle" && character.key !== shownKey;
  for (const room of rooms) {
    if (room.kind !== "project") continue;
    for (const character of room.characters) {
      const actor = actors.get(character.key);
      if (!actor) continue;
      const { trip } = actor;
      if (trip) {
        if (trip.stage === "stay") trip.stayMs -= dtMs;
        if (!free(character) || trip.stayMs <= 0 || takenByResting(lounge, trip.loungeSeat)) {
          endTrip(actor, rooms);
        }
        continue;
      }
      if (!free(character) || isWalking(actor) || visitors >= MAX_VISITORS) continue;
      if (!tripStartsBetween(character.key, time - dtMs, time)) continue;
      const seat = freeLoungeSeat(lounge, actors, character.key);
      if (seat === null) continue;
      startTrip(actor, rooms, seat, tripStayMs(character.key));
      visitors++;
    }
  }
}
