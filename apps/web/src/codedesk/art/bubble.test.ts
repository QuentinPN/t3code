import { describe, expect, it } from "vite-plus/test";

import { SLEEP_CYCLE_MS, calloutBubbleAt, sleepBubbleAt, typingBubbleAt } from "./bubble.ts";

const KEYS = Array.from({ length: 12 }, (_, index) => `env:thread-${index}`);
const FRAME = 1000 / 60;

/** The bubbles a sleeper shows over one cycle from `from`, looked at every frame. */
const cycleOf = (key: string, from = 0) =>
  Array.from({ length: Math.ceil(SLEEP_CYCLE_MS / FRAME) }, (_, tick) =>
    sleepBubbleAt(key, from + tick * FRAME, false),
  );

describe("sleepBubbleAt", () => {
  it("comes and goes about every 3 s: grows, shows its zZ, then is gone a while", () => {
    expect(SLEEP_CYCLE_MS).toBeGreaterThanOrEqual(2500);
    expect(SLEEP_CYCLE_MS).toBeLessThanOrEqual(3500);
    for (const key of KEYS) {
      const seen = new Set(cycleOf(key));
      expect(seen).toContain("tiny");
      expect(seen).toContain("zz");
      expect(seen).toContain(null);
      expect(cycleOf(key, 7 * SLEEP_CYCLE_MS)).toEqual(cycleOf(key));
    }
  });

  // A big bubble with nothing in it reads as a glitch, not as someone falling asleep.
  it("never shows a big bubble empty: past a small puff it holds its z", () => {
    for (const key of KEYS) {
      for (const bubble of cycleOf(key)) {
        expect([null, "tiny", "small", "z-faint", "z", "zz-faint", "zz"]).toContain(bubble);
      }
    }
  });

  it("keeps each sleeper at its own point of the cycle", () => {
    const shown = new Set(KEYS.map((key) => sleepBubbleAt(key, 0, false)));
    expect(shown.size).toBeGreaterThan(1);
  });

  it("holds a full zZ bubble still under reduced motion", () => {
    for (let time = 0; time < SLEEP_CYCLE_MS; time += 100) {
      expect(sleepBubbleAt(KEYS[0] ?? "", time, true)).toBe("zz");
    }
  });
});

describe("calloutBubbleAt", () => {
  it.each(["question", "exclaim", "check", "cross"] as const)(
    "pops in small, then holds its full %s bubble still",
    (callout) => {
      const since = 10_000;
      const shown = Array.from({ length: 60 }, (_, tick) =>
        calloutBubbleAt(callout, since, since + tick * FRAME, false),
      );
      expect(shown[0]).toBe("small");
      const settled = shown.indexOf(callout);
      expect(settled * FRAME).toBeLessThanOrEqual(300);
      expect(shown.slice(settled).every((bubble) => bubble === callout)).toBe(true);
    },
  );

  it("shows the full bubble at once under reduced motion", () => {
    expect(calloutBubbleAt("exclaim", 10_000, 10_000, true)).toBe("exclaim");
  });
});

describe("typingBubbleAt", () => {
  it("lifts each of its dots in turn, each worker on its own beat", () => {
    for (const key of KEYS) {
      const seen = new Set(
        Array.from({ length: 60 }, (_, tick) => typingBubbleAt(key, tick * FRAME, false)),
      );
      expect(seen).toEqual(new Set(["typing-0", "typing-1", "typing-2"]));
    }
    expect(new Set(KEYS.map((key) => typingBubbleAt(key, 0, false))).size).toBeGreaterThan(1);
  });

  it("holds its dots still under reduced motion", () => {
    const shown = new Set(
      Array.from({ length: 60 }, (_, tick) => typingBubbleAt(KEYS[0] ?? "", tick * FRAME, true)),
    );
    expect(shown.size).toBe(1);
  });
});
