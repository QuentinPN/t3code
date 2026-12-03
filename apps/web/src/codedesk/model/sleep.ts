// How a character sleeps in its seat, by how long it has slept: first it nods off, the head
// drooping and jerking back up; then it slumps, its head fallen on a shoulder (now and then rolling
// over to the other one), a snot bubble at its nose swelling with each breath until one bursts and
// startles it awake an instant. Seeded by its key like its idle life. Pure.
import { hashOf, mixHash } from "./hash.ts";

/** How long a character nods off before it sleeps deeply. */
export const DOZING_MS = 2 * 60_000;

/** One nod in each NOD_SLOT_MS, starting up to NOD_JITTER_MS into it. */
const NOD_SLOT_MS = 3600;
const NOD_JITTER_MS = 800;
/** The head droops a row each DROOP_STEP_MS, down to MAX_DROOP, then jerks up, eyes open. */
const DROOP_STEP_MS = 500;
const MAX_DROOP = 3;
const JERK_MS = 300;

/** One roll to the other shoulder in each ROLL_SLOT_MS, up to ROLL_JITTER_MS into it: 40 to 90 s apart. */
const ROLL_SLOT_MS = 65_000;
const ROLL_JITTER_MS = 25_000;
const ROLL_SALT = 0x5a17;
/** How long the head passes upright as it rolls over. */
const ROLLING_MS = 300;

const BREATH_MS = 3000;
/** The bubble's size over each quarter of a breath; on the last breath of a round it outgrows them. */
const SWELL = [1, 2, 2, 1] as const;
const BURST_AT_MS = BREATH_MS / 2;
const BURST_MS = 150;
const STARTLE_MS = 500;

/** Which shoulder a slumped head lies on, from the character's own right as drawn facing right. */
export type Tilt = -1 | 0 | 1;

export interface SleepLife {
  /** Eyes shut. */
  readonly asleep: boolean;
  /** How many rows the head hangs forward while nodding off. */
  readonly droop: number;
  /** The shoulder a slumped head lies on; 0 upright. */
  readonly tilt: Tilt;
  /** The snot bubble's size (1 to 4), "burst" the instant it pops, or none. */
  readonly snot: 1 | 2 | 3 | 4 | "burst" | null;
}

const UPRIGHT: SleepLife = { asleep: true, droop: 0, tilt: 0, snot: null };

function nodding(seed: number, time: number): SleepLife {
  const at = time + seed;
  const slot = Math.floor(at / NOD_SLOT_MS);
  const into = (at % NOD_SLOT_MS) - (mixHash(seed, slot) % NOD_JITTER_MS);
  const drooping = (MAX_DROOP + 1) * DROOP_STEP_MS;
  if (into < 0) return UPRIGHT;
  if (into < drooping) return { ...UPRIGHT, droop: Math.floor(into / DROOP_STEP_MS) };
  if (into < drooping + JERK_MS) return { ...UPRIGHT, asleep: false };
  return UPRIGHT;
}

/** The shoulder the head lies on at `time`, or 0 while it rolls over. */
function tiltAt(seed: number, time: number): Tilt {
  const at = time + seed;
  const slot = Math.floor(at / ROLL_SLOT_MS);
  const into = (at % ROLL_SLOT_MS) - (mixHash(seed ^ ROLL_SALT, slot) % ROLL_JITTER_MS);
  if (into >= 0 && into < ROLLING_MS) return 0;
  return (seed + slot + (into >= 0 ? 1 : 0)) % 2 === 0 ? 1 : -1;
}

function slumped(seed: number, time: number): SleepLife {
  const tilt = tiltAt(seed, time);
  const breaths = 3 + (seed % 2);
  const at = (time + seed) % (breaths * BREATH_MS);
  const breath = Math.floor(at / BREATH_MS);
  const into = at % BREATH_MS;
  const quarter = Math.floor(into / (BREATH_MS / 4));
  const last = breath === breaths - 1;
  const startled =
    last && into >= BURST_AT_MS + BURST_MS && into < BURST_AT_MS + BURST_MS + STARTLE_MS;
  if (startled) return { ...UPRIGHT, asleep: false };
  const asleep: SleepLife = { ...UPRIGHT, tilt };
  if (tilt === 0) return asleep;
  if (!last) return { ...asleep, snot: SWELL[quarter] ?? null };
  if (into < BURST_AT_MS) return { ...asleep, snot: quarter === 0 ? 3 : 4 };
  if (into < BURST_AT_MS + BURST_MS) return { ...asleep, snot: "burst" };
  return asleep;
}

/**
 * How a sleeper shows at `time`, asleep since `since` (ms, on the same clock). Reduced motion
 * holds it still, slumped on its own shoulder.
 */
export function sleepLifeAt(
  key: string,
  since: number,
  time: number,
  reducedMotion: boolean,
): SleepLife {
  const seed = hashOf(key);
  if (reducedMotion) return { ...UPRIGHT, tilt: seed % 2 === 0 ? 1 : -1 };
  return time - since < DOZING_MS ? nodding(seed, time) : slumped(seed, time);
}
