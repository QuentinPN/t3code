import { describe, expect, it } from "vite-plus/test";

import { idleLifeAt, tripStartsBetween, tripStayMs, type IdleLife } from "./idle.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const FRAME = 1000 / 12;
const KEYS = Array.from({ length: 12 }, (_, index) => `env:thread-${index}`);

/** Each stretch of time `pick` holds true, sampled every `everyMs` from 0 to `forMs`. */
function runs(key: string, pick: (life: IdleLife) => boolean, forMs: number, everyMs = 10) {
  const lengths: number[] = [];
  let length = 0;
  for (let time = 0; time < forMs; time += everyMs) {
    if (pick(idleLifeAt(key, time))) length += everyMs;
    else if (length > 0) {
      lengths.push(length);
      length = 0;
    }
  }
  return lengths;
}

describe("idleLifeAt", () => {
  it("blinks every 3 to 6 seconds, the eyes shut for an instant", () => {
    for (const key of KEYS) {
      const blinks = runs(key, (life) => life.blinking, MINUTE);
      expect(blinks.length).toBeGreaterThanOrEqual(10);
      expect(blinks.length).toBeLessThanOrEqual(20);
      expect(Math.max(...blinks)).toBeLessThanOrEqual(150);
    }
  });

  // A bob at frame rate would read as a shiver, not as breathing.
  it("breathes on a slow rhythm", () => {
    for (const key of KEYS) {
      const breaths = runs(key, (life) => life.breathing, MINUTE);
      expect(breaths.length).toBeGreaterThanOrEqual(10);
      expect(breaths.length).toBeLessThanOrEqual(20);
    }
  });

  it("makes each gesture rare and a few seconds long", () => {
    const seen = new Set<string>();
    for (const key of KEYS) {
      const gestures = runs(
        key,
        (life) => {
          seen.add(life.gesture);
          return life.gesture !== "none";
        },
        60 * MINUTE,
        100,
      );
      const busy = gestures.reduce((total, length) => total + length, 0);
      expect(busy).toBeLessThan(0.1 * 60 * MINUTE);
      expect(Math.max(...gestures)).toBeLessThanOrEqual(3 * SECOND);
    }
    expect(seen).toEqual(new Set(["none", "glance", "stretch", "sip"]));
  });

  it("moves no two characters in step", () => {
    const blinkingAt = (key: string) =>
      Array.from({ length: 600 }, (_, tick) => idleLifeAt(key, tick * 10).blinking).join();
    expect(new Set(KEYS.map(blinkingAt)).size).toBeGreaterThan(KEYS.length / 2);
  });
});

describe("tripStartsBetween", () => {
  /** How many trips a character would start in an hour of frames. */
  const tripsInAnHour = (key: string) => {
    let trips = 0;
    for (let time = FRAME; time <= 60 * MINUTE; time += FRAME) {
      if (tripStartsBetween(key, time - FRAME, time)) trips++;
    }
    return trips;
  };

  // A trip decided per frame instead of per slot would send a character off every frame.
  it("sends an idle character to the lounge now and then, at most once a minute", () => {
    const trips = KEYS.map(tripsInAnHour);
    expect(trips.every((count) => count <= 60)).toBe(true);
    expect(trips.reduce((total, count) => total + count, 0)).toBeGreaterThan(KEYS.length * 5);
  });
});

describe("tripStayMs", () => {
  it("keeps a character in the lounge 20 to 45 seconds", () => {
    for (const key of KEYS) {
      expect(tripStayMs(key)).toBeGreaterThanOrEqual(20 * SECOND);
      expect(tripStayMs(key)).toBeLessThan(45 * SECOND);
    }
  });
});
