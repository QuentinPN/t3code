// Derived from OpenSpace src/room/visitors.ts (MIT, see ../NOTICE): when a free member of the team
// drops by a project room to chat with someone at their desk, and for how long. A slot always rolls
// the same visit; never more than MAX_VISITORS at once, nor two on one host. Pure.
import { mixHash } from "./hash.ts";

/** One visit may start in one VISIT_SLOT_MS out of VISIT_ODDS: about every two minutes. */
const VISIT_SLOT_MS = 60_000;
const VISIT_ODDS = 2;
const VISIT_SALT = 0x51e7;
const STAY_MS = 25_000;
const STAY_SPREAD_MS = 20_000;
export const MAX_VISITORS = 2;

/** Someone at their desk a visitor may stand by. */
export interface Host {
  readonly roomKey: string;
  /** The thread's key. */
  readonly key: string;
}

export interface Visit {
  readonly memberId: string;
  readonly roomKey: string;
  readonly hostKey: string;
  /** How long it stays once by its host. */
  readonly stayMs: number;
}

/** The roll of a visit due some time after `from` and up to `to` (ms), or null when none is. */
export function visitRollBetween(from: number, to: number): number | null {
  const last = Math.floor(to / VISIT_SLOT_MS);
  for (let slot = Math.floor(from / VISIT_SLOT_MS) + 1; slot <= last; slot++) {
    const roll = mixHash(VISIT_SALT, slot);
    if (roll % VISIT_ODDS === 0) return roll;
  }
  return null;
}

/**
 * Who goes where on a visit `roll`ed by visitRollBetween: a member of `free` not already on a
 * visit, by a host nobody visits; null when there is no room for one more, or nobody to send or
 * to visit.
 */
export function pickVisit(
  roll: number,
  free: readonly string[],
  hosts: readonly Host[],
  visiting: readonly { readonly memberId: string; readonly hostKey: string }[],
): Visit | null {
  if (visiting.length >= MAX_VISITORS) return null;
  const members = free.filter((id) => !visiting.some(({ memberId }) => memberId === id));
  const open = hosts.filter(({ key }) => !visiting.some(({ hostKey }) => hostKey === key));
  const memberId = members[mixHash(roll, 1) % Math.max(1, members.length)];
  const host = open[mixHash(roll, 2) % Math.max(1, open.length)];
  if (memberId === undefined || host === undefined) return null;
  return {
    memberId,
    roomKey: host.roomKey,
    hostKey: host.key,
    stayMs: STAY_MS + (mixHash(roll, 3) % STAY_SPREAD_MS),
  };
}
