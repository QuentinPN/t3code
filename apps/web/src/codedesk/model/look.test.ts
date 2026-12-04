import { GEAR_SLOTS, Look, isCostumePiece } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { FANCY_SKINS, randomLook, strangerLook } from "./look.ts";

const isLook = Schema.is(Look);
const SEEDS = Array.from({ length: 200 }, (_, index) => `seed-${index}`);

describe.each([
  ["randomLook", randomLook],
  ["strangerLook", strangerLook],
])("%s", (_name, lookOf) => {
  it("only draws traits the schema accepts", () => {
    expect(SEEDS.filter((seed) => !isLook(lookOf(seed)))).toEqual([]);
  });

  it("draws the same look for the same seed", () => {
    expect(lookOf("env:thread")).toEqual(lookOf("env:thread"));
  });

  it("varies with the seed", () => {
    expect(new Set(SEEDS.map((seed) => JSON.stringify(lookOf(seed)))).size).toBeGreaterThan(100);
  });
});

describe("randomLook", () => {
  const looks = SEEDS.map(randomLook);

  it("grows the beard the colour of the hair", () => {
    expect(looks.filter((look) => look.beardColor !== look.hairColor)).toEqual([]);
  });

  it("wears one accessory at most, and no headphones over a hat", () => {
    const accessories = (look: Look) => GEAR_SLOTS.filter((slot) => look[slot] !== "none").length;
    expect(looks.filter((look) => accessories(look) > 1)).toEqual([]);
    expect(looks.filter((look) => look.headphones && look.hat !== "none")).toEqual([]);
  });

  it("never draws a costume piece, a blanket or a bare chest", () => {
    const odd = (look: Look) =>
      [look.top, look.bottom, look.shoes, look.hat].some(isCostumePiece) ||
      look.top === "blanket" ||
      look.top === "none";
    expect(looks.filter(odd)).toEqual([]);
  });

  it("keeps out-of-this-world skins the exception", () => {
    const fancy: readonly string[] = FANCY_SKINS;
    expect(looks.filter((look) => fancy.includes(look.skin)).length).toBeLessThan(30);
  });
});
