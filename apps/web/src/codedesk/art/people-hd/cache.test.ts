import { describe, expect, it } from "vite-plus/test";

import { boundedCache } from "./cache.ts";

describe("boundedCache", () => {
  it("drops the least recently used entry once over its limit", () => {
    const cache = boundedCache<string, number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.get("a");
    cache.set("c", 3);
    expect([cache.get("a"), cache.get("b"), cache.get("c")]).toEqual([1, undefined, 3]);
  });
});
