// How a character sleeps at its desk, by how long it has slept: first it nods off, the head
// drooping and jerking back up; then it sleeps with its head on its folded arms, its back rising
// and falling, a snot bubble at its nose swelling with each breath until one bursts and startles
// it awake an instant. Seeded by its key like its idle life. Pure.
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

const BREATH_MS = 3000;
/** The bubble's size over each quarter of a breath; on the last breath of a round it outgrows them. */
const SWELL = [1, 2, 2, 1] as const;
const BURST_AT_MS = BREATH_MS / 2;
const BURST_MS = 150;
const STARTLE_MS = 500;

export interface SleepLife {
  /** Eyes shut. */
  readonly asleep: boolean;
  /** How many rows the head hangs forward while nodding off. */
  readonly droop: number;
  /** The head on the folded arms. */
  readonly onDesk: boolean;
  /** The in-breath: the back risen. */
  readonly breathingIn: boolean;
  /** The snot bubble's size (1 to 4), "burst" the instant it pops, or none. */
  readonly snot: 1 | 2 | 3 | 4 | "burst" | null;
}

const UPRIGHT: SleepLife = {
  asleep: true,
  droop: 0,
  onDesk: false,
  breathingIn: false,
  snot: null,
};
const ON_DESK: SleepLife = { ...UPRIGHT, onDesk: true };
/** A sleeper away from a desk, or under reduced motion away from one: still, the head hung. */
const SLUMPED: SleepLife = { ...UPRIGHT, droop: 2 };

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

function deepAsleep(seed: number, time: number): SleepLife {
  const breaths = 3 + (seed % 2);
  const at = (time + seed) % (breaths * BREATH_MS);
  const breath = Math.floor(at / BREATH_MS);
  const into = at % BREATH_MS;
  const breathingIn = into < BREATH_MS / 2;
  const quarter = Math.floor(into / (BREATH_MS / 4));
  if (breath < breaths - 1) {
    return { ...ON_DESK, breathingIn, snot: SWELL[quarter] ?? null };
  }
  if (into < BURST_AT_MS) return { ...ON_DESK, breathingIn, snot: quarter === 0 ? 3 : 4 };
  if (into < BURST_AT_MS + BURST_MS) return { ...ON_DESK, snot: "burst" };
  if (into < BURST_AT_MS + BURST_MS + STARTLE_MS) return { ...UPRIGHT, asleep: false };
  return ON_DESK;
}

/**
 * How a sleeper shows at `time`, asleep since `since` (ms, on the same clock), at a desk or not.
 * Reduced motion holds it still: its head on its arms at a desk, hung elsewhere.
 */
export function sleepLifeAt(
  key: string,
  since: number,
  time: number,
  atDesk: boolean,
  reducedMotion: boolean,
): SleepLife {
  if (!atDesk) return SLUMPED;
  if (reducedMotion) return ON_DESK;
  const seed = hashOf(key);
  return time - since < DOZING_MS ? nodding(seed, time) : deepAsleep(seed, time);
}
