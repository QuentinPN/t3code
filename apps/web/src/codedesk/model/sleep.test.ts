import { describe, expect, it } from "vite-plus/test";

import { DOZING_MS, sleepLifeAt, type SleepLife } from "./sleep.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const FRAME = 1000 / 60;
const KEYS = Array.from({ length: 12 }, (_, index) => `env:thread-${index}`);
const LONG_ASLEEP = Number.NEGATIVE_INFINITY;

/** What a sleeper shows each frame from `from` for `forMs`. */
const over = (key: string, since: number, from: number, forMs: number, atDesk = true) =>
  Array.from({ length: Math.ceil(forMs / FRAME) }, (_, tick) =>
    sleepLifeAt(key, since, from + tick * FRAME, atDesk, false),
  );

/** Each whole stretch of frames `pick` holds true, in ms: none cut by the start or the end. */
function runs(lives: readonly SleepLife[], pick: (life: SleepLife) => boolean) {
  const lengths: number[] = [];
  let length = 0;
  const start = lives.findIndex((life) => !pick(life));
  for (const life of lives.slice(Math.max(0, start))) {
    if (pick(life)) length += FRAME;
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
      expect(lives.every((life) => !life.onDesk && life.snot === null)).toBe(true);
      expect(Math.max(...lives.map((life) => life.droop))).toBeGreaterThanOrEqual(2);
      const drooping = runs(lives, (life) => life.droop > 0);
      expect(drooping.length).toBeGreaterThanOrEqual(10);
      expect(Math.min(...drooping)).toBeGreaterThanOrEqual(1.2 * SECOND);
      const jerks = runs(lives, (life) => !life.asleep);
      expect(Math.abs(jerks.length - drooping.length)).toBeLessThanOrEqual(1);
      expect(Math.max(...jerks)).toBeLessThanOrEqual(0.5 * SECOND);
    }
  });

  it("sleeps with its head on the desk once it has slept a while", () => {
    for (const key of KEYS) {
      const lives = over(key, 0, DOZING_MS, MINUTE);
      expect(lives.filter((life) => life.asleep).every((life) => life.onDesk)).toBe(true);
      const inBreaths = runs(lives, (life) => life.onDesk && life.breathingIn);
      expect(inBreaths.length).toBeGreaterThanOrEqual(15);
      expect(inBreaths.length).toBeLessThanOrEqual(25);
    }
  });

  it("bursts its snot bubble every 3 to 4 breaths, bigger than ever, and startles awake briefly", () => {
    for (const key of KEYS) {
      const lives = over(key, LONG_ASLEEP, 0, MINUTE);
      const bursts = runs(lives, (life) => life.snot === "burst");
      expect(bursts.length).toBeGreaterThanOrEqual(5);
      expect(bursts.length).toBeLessThanOrEqual(7);
      lives.forEach((life, index) => {
        if (life.snot !== "burst" || lives[index - 1]?.snot === "burst") return;
        expect(lives[index - 1]?.snot).toBe(4);
        const after = lives.slice(index).find((next) => next.snot !== "burst");
        expect(after).toMatchObject({ asleep: false, onDesk: false, droop: 0 });
      });
      const startles = runs(lives, (life) => !life.asleep);
      expect(startles.every((length) => length >= 0.4 * SECOND && length <= 0.6 * SECOND)).toBe(
        true,
      );
      const sizes = new Set(lives.map((life) => life.snot));
      expect(sizes).toEqual(new Set([1, 2, 3, 4, "burst", null]));
    }
  });

  it("moves no two sleepers in step", () => {
    const burstsOf = (key: string) =>
      over(key, LONG_ASLEEP, 0, 20 * SECOND)
        .map((life) => life.snot === "burst")
        .join();
    expect(new Set(KEYS.map(burstsOf)).size).toBeGreaterThan(KEYS.length / 2);
  });

  it("only hangs its head, still, away from a desk", () => {
    const lives = over(KEYS[0] ?? "", LONG_ASLEEP, 0, MINUTE, false);
    expect(new Set(lives.map((life) => JSON.stringify(life))).size).toBe(1);
    expect(lives[0]).toMatchObject({ asleep: true, onDesk: false, snot: null });
    expect(lives[0]?.droop).toBeGreaterThan(0);
  });

  it("holds its head on the desk, still, under reduced motion", () => {
    for (const since of [0, LONG_ASLEEP]) {
      for (let time = 0; time < MINUTE; time += 250) {
        expect(sleepLifeAt(KEYS[0] ?? "", since, time, true, true)).toEqual({
          asleep: true,
          droop: 0,
          onDesk: true,
          breathingIn: false,
          snot: null,
        });
      }
    }
  });
});
