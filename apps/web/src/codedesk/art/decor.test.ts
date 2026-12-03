import { describe, expect, it } from "vite-plus/test";

import { standbyDotAt } from "./decor.ts";

const MINUTE = 60_000;
const FRAME = 1000 / 60;
/** The room a 2 x 2 dot has on a back desk's screen, from its bottom left. */
const SCREEN = { along: 16, up: 8 } as const;

describe("standbyDotAt", () => {
  // A dot past the screen's edge would draw on the monitor's frame or the wall.
  it("bounces all over the screen without ever leaving it", () => {
    const seen = new Set<string>();
    for (let time = 0; time < 10 * MINUTE; time += FRAME) {
      const { along, up } = standbyDotAt(time, false);
      expect(along).toBeGreaterThanOrEqual(0);
      expect(along).toBeLessThanOrEqual(SCREEN.along);
      expect(up).toBeGreaterThanOrEqual(0);
      expect(up).toBeLessThanOrEqual(SCREEN.up);
      seen.add(`${along},${up}`);
    }
    expect(seen.size).toBeGreaterThan(((SCREEN.along + 1) * (SCREEN.up + 1)) / 2);
  });

  it("holds the dot still under reduced motion", () => {
    const at = standbyDotAt(0, true);
    for (let time = 0; time < MINUTE; time += 1000) expect(standbyDotAt(time, true)).toEqual(at);
  });
});
