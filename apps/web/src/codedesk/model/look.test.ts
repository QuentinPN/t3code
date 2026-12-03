import { Look } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { randomLook, strangerLook } from "./look.ts";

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
