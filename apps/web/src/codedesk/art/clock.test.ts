import { describe, expect, it } from "vite-plus/test";

import { AMBIANCES } from "./ambiances/index.ts";
import { clockBubbleAnchor, clockShape } from "./clock.ts";
import { ROOM_CLOCK } from "./decor.ts";
import { HOMES } from "./home/index.ts";

describe("clockBubbleAnchor", () => {
  it("points at the top middle of every clock a click can hit", () => {
    const clocks = [
      ROOM_CLOCK,
      ...Object.values(AMBIANCES).map((ambiance) => ambiance.clock),
      ...Object.values(HOMES).map((home) => home.clock),
    ];
    for (const clock of clocks) {
      const shape = clockShape(clock);
      const { x, y } = clockBubbleAnchor(clock);
      expect(y).toBe(shape.y0);
      expect(x).toBeGreaterThanOrEqual(shape.x0);
      expect(x).toBeLessThanOrEqual(shape.x0 + shape.width);
    }
  });
});
