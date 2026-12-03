import { describe, expect, it } from "vite-plus/test";

import { DOZING_MS, sleepLifeAt, type SleepLife } from "./sleep.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const FRAME = 1000 / 60;
const KEYS = Array.from({ length: 12 }, (_, index) => `env:thread-${index}`);
const LONG_ASLEEP = Number.NEGATIVE_INFINITY;

/** What a sleeper shows each `everyMs` from `from` for `forMs`. */
const over = (key: string, since: number, from: number, forMs: number, everyMs = FRAME) =>
  Array.from({ length: Math.ceil(forMs / everyMs) }, (_, tick) =>
    sleepLifeAt(key, since, from + tick * everyMs, false),
  );

/** Each whole stretch of samples `pick` holds true, in ms: none cut by the start or the end. */
function runs(lives: readonly SleepLife[], pick: (life: SleepLife) => boolean, everyMs = FRAME) {
  const lengths: number[] = [];
  let length = 0;
  const start = lives.findIndex((life) => !pick(life));
  for (const life of lives.slice(Math.max(0, start))) {
    if (pick(life)) length += everyMs;
    else if (length > 0) {
      lengths.push(length);
      length = 0;
    }
  }
  return lengths;
}

describe("sleepLifeAt", () => {
  it("nods off first: the head droops slowly, then jerks up, again and again", () => {
    for (const key of KEYS) {
      const lives = over(key, 0, 0, MINUTE);
      expect(lives.every((life) => life.tilt === 0 && life.snot === null)).toBe(true);
      expect(Math.max(...lives.map((life) => life.droop))).toBeGreaterThanOrEqual(2);
      const drooping = runs(lives, (life) => life.droop > 0);
      expect(drooping.length).toBeGreaterThanOrEqual(10);
      expect(Math.min(...drooping)).toBeGreaterThanOrEqual(1.2 * SECOND);
      const jerks = runs(lives, (life) => !life.asleep);
      expect(Math.abs(jerks.length - drooping.length)).toBeLessThanOrEqual(1);
      expect(Math.max(...jerks)).toBeLessThanOrEqual(0.5 * SECOND);
    }
  });

  it("slumps on a shoulder once it has slept a while", () => {
    for (const key of KEYS) {
      const lives = over(key, 0, DOZING_MS, MINUTE);
      const shown = lives.filter((life) => life.asleep);
      expect(shown.every((life) => life.droop === 0)).toBe(true);
      expect(shown.filter((life) => life.tilt !== 0).length).toBeGreaterThan(0.95 * shown.length);
    }
  });

  // A roll each frame would read as a shake; never rolling, as a frozen sleeper.
  it("rolls its head over to the other shoulder every 40 to 90 seconds", () => {
    const first = new Set<number>();
    for (const key of KEYS) {
      const everyMs = 100;
      const lives = over(key, LONG_ASLEEP, 0, 20 * MINUTE, everyMs);
      // A startle lifts the head an instant: the head stays on its shoulder all the same.
      const rolls: number[] = [];
      let side = 0;
      lives.forEach((life, tick) => {
        if (!life.asleep || life.tilt === 0) return;
        if (side !== 0 && life.tilt !== side) rolls.push(tick * everyMs);
        side = life.tilt;
      });
      const gaps = rolls.slice(1).map((at, index) => at - (rolls[index] ?? 0));
      expect(gaps.length).toBeGreaterThanOrEqual(10);
      expect(gaps.filter((gap) => gap < 39 * SECOND || gap > 91 * SECOND)).toEqual([]);
      first.add(lives.find((life) => life.asleep && life.tilt !== 0)?.tilt ?? 0);
    }
    expect(first).toEqual(new Set([-1, 1]));
  });

  it("bursts its snot bubble every 3 to 4 breaths, bigger than ever, and startles awake briefly", () => {
    for (const key of KEYS) {
      const lives = over(key, LONG_ASLEEP, 0, MINUTE);
      if (lives.some((life) => life.drool !== null)) continue;
      const bursts = runs(lives, (life) => life.snot === "burst");
      expect(bursts.length).toBeGreaterThanOrEqual(4);
      expect(bursts.length).toBeLessThanOrEqual(7);
      lives.forEach((life, index) => {
        if (life.snot !== "burst" || lives[index - 1]?.snot === "burst") return;
        const next = lives.slice(index, index + Math.ceil(400 / FRAME));
        expect(next).toContainEqual({ asleep: false, droop: 0, tilt: 0, snot: null, drool: null });
      });
      const startles = runs(lives, (life) => !life.asleep);
      expect(startles.filter((length) => length < 0.4 * SECOND || length > 0.6 * SECOND)).toEqual(
        [],
      );
      expect(new Set(lives.map((life) => life.snot))).toEqual(new Set([1, 2, 3, 4, "burst", null]));
    }
  });

  it("drools instead on some sleepers: a drop growing slowly at its mouth, dripping every few seconds", () => {
    const droolers = KEYS.map((key) => over(key, LONG_ASLEEP, 0, MINUTE)).filter((lives) =>
      lives.some((life) => life.drool !== null),
    );
    expect(droolers.length).toBeGreaterThan(0);
    expect(droolers.length).toBeLessThan(KEYS.length);
    for (const lives of droolers) {
      expect(lives.every((life) => life.snot === null && life.asleep)).toBe(true);
      expect(Math.min(...runs(lives, (life) => life.drool === 1))).toBeGreaterThanOrEqual(
        1.5 * SECOND,
      );
      const drips = runs(lives, (life) => life.drool === "drip");
      expect(drips.length).toBeGreaterThanOrEqual(5);
      expect(drips.length).toBeLessThanOrEqual(8);
      const seen = new Set(lives.map((life) => life.drool));
      for (const drool of [1, 2, 3, "drip"] as const) expect(seen).toContain(drool);
    }
  });

  it("moves no two sleepers in step", () => {
    const burstsOf = (key: string) =>
      over(key, LONG_ASLEEP, 0, 20 * SECOND)
        .map((life) => life.snot === "burst")
        .join();
    expect(new Set(KEYS.map(burstsOf)).size).toBeGreaterThan(KEYS.length / 2);
  });

  it("holds its slumped pose still under reduced motion", () => {
    for (const since of [0, LONG_ASLEEP]) {
      const lives = Array.from({ length: 240 }, (_, tick) =>
        sleepLifeAt(KEYS[0] ?? "", since, tick * 250, true),
      );
      expect(new Set(lives.map((life) => JSON.stringify(life))).size).toBe(1);
      expect(lives[0]).toMatchObject({ asleep: true, droop: 0, snot: null });
      expect(lives[0]?.tilt).not.toBe(0);
    }
  });
});
