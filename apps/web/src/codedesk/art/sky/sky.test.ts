import { describe, expect, it } from "vite-plus/test";

import { SKY_PALETTE } from "../palettes/sky.ts";
import { channelsOf } from "../pixels.ts";
import { skyMoves } from "./index.ts";
import { skyLightAt } from "./kit.ts";

describe("skyLightAt", () => {
  it.each([
    { hour: 2, frame: SKY_PALETTE.night, stars: 1 },
    { hour: 7, frame: SKY_PALETTE.dawn, stars: 0.2 },
    { hour: 12, frame: SKY_PALETTE.day, stars: 0 },
    { hour: 19.5, frame: SKY_PALETTE.dusk, stars: 0.2 },
    { hour: 23, frame: SKY_PALETTE.night, stars: 1 },
  ])("paints the sky of $hour h in its keyframe's colours", ({ hour, frame, stars }) => {
    const light = skyLightAt(hour);
    expect(light.skyTop).toEqual(channelsOf(frame.top));
    expect(light.skyBottom).toEqual(channelsOf(frame.bottom));
    expect(light.stars).toBe(stars);
  });
});

describe("skyMoves", () => {
  const at = (hour: number) => new Date(2026, 11, 4, hour).getTime();

  it("keeps the frames coming for the clouds of the day, not for a still night", () => {
    expect(skyMoves({ ambiance: "office", shownAt: at(12), festival: null })).toBe(true);
    expect(skyMoves({ ambiance: "office", shownAt: at(2), festival: null })).toBe(false);
  });

  it("keeps them coming at night for the snow of Christmas and the fireworks of the new year", () => {
    expect(skyMoves({ ambiance: "office", shownAt: at(2), festival: "christmas" })).toBe(true);
    expect(skyMoves({ ambiance: "office", shownAt: at(2), festival: "newYear" })).toBe(true);
  });

  it("keeps them coming for an ambiance whose sky moves at every hour", () => {
    expect(skyMoves({ ambiance: "dungeon", shownAt: at(2), festival: null })).toBe(true);
  });
});
