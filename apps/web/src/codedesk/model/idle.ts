// What a character does while nothing calls on it: it breathes, blinks, now and then glances aside,
// stretches or sips its coffee, and now and then goes to sit in the lounge. Each rhythm is seeded by
// its key, so no two characters move in step and the same key at the same time does the same. Pure.
import { hashOf, mixHash } from "./hash.ts";

const BREATH_MS = 3600;
/** The part of a breath the head dips, a pixel. */
const BREATH_OUT_MS = 1400;
const BLINK_MS = 150;
/** Each character blinks every 3 to 6 s, at its own pace. */
const BLINK_EVERY_MS = 3000;
const BLINK_SPREAD_MS = 3000;
/** One gesture, of GESTURE_MS, in one GESTURE_SLOT_MS out of GESTURE_ODDS: about every 80 s. */
const GESTURE_SLOT_MS = 20_000;
const GESTURE_MS = 3000;
const GESTURE_ODDS = 4;
/** One trip to the lounge starts in one TRIP_SLOT_MS out of TRIP_ODDS: about every 4 minutes. */
const TRIP_SLOT_MS = 60_000;
const TRIP_ODDS = 4;
const TRIP_SALT = 0x7419;
const STAY_MS = 20_000;
const STAY_SPREAD_MS = 25_000;

export type IdleGesture = "none" | "glance" | "stretch" | "sip";
const GESTURES = ["glance", "stretch", "sip"] as const;

export interface IdleLife {
  /** The head dips a pixel: the out-breath. */
  readonly breathing: boolean;
  readonly blinking: boolean;
  readonly gesture: IdleGesture;
}

function gestureAt(seed: number, time: number): IdleGesture {
  const at = time + seed;
  const roll = mixHash(seed, Math.floor(at / GESTURE_SLOT_MS));
  if (roll % GESTURE_ODDS !== 0) return "none";
  const start = (roll >>> 8) % (GESTURE_SLOT_MS - GESTURE_MS);
  const into = (at % GESTURE_SLOT_MS) - start;
  return into >= 0 && into < GESTURE_MS
    ? (GESTURES[(roll >>> 4) % GESTURES.length] ?? "none")
    : "none";
}

/** What a character's idle life shows at `time` (ms). */
export function idleLifeAt(key: string, time: number): IdleLife {
  const seed = hashOf(key);
  const at = time + seed;
  return {
    breathing: at % BREATH_MS < BREATH_OUT_MS,
    blinking: at % (BLINK_EVERY_MS + (seed % BLINK_SPREAD_MS)) < BLINK_MS,
    gesture: gestureAt(seed, time),
  };
}

/** Whether a character's rhythm sends it to the lounge some time after `from` and up to `to`. */
export function tripStartsBetween(key: string, from: number, to: number): boolean {
  const seed = hashOf(key);
  const last = Math.floor((to + seed) / TRIP_SLOT_MS);
  for (let slot = Math.floor((from + seed) / TRIP_SLOT_MS) + 1; slot <= last; slot++) {
    if (mixHash(seed ^ TRIP_SALT, slot) % TRIP_ODDS === 0) return true;
  }
  return false;
}

/** How long a character sits in the lounge once there: 20 to 45 s. */
export const tripStayMs = (key: string) => STAY_MS + (hashOf(key) % STAY_SPREAD_MS);
