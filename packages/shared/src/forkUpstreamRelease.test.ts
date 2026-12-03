import { describe, expect, it } from "@effect/vitest";

import { isNewerStableRelease } from "./forkUpstreamRelease.ts";

describe("isNewerStableRelease", () => {
  it.each([
    ["0.0.5", "v0.0.6", true],
    ["0.0.5", "v0.0.5", false],
    ["0.1.0", "v0.0.9", false],
    ["0.0.5-fork.1", "v0.0.5", false],
    ["0.0.5-fork.1", "v0.0.6", true],
    ["0.0.5-nightly.20260101.3+abc", "v0.0.5", false],
    ["0.0.5", "v0.0.6-alpha.1", false],
    ["0.0.5", "not-a-version", false],
  ])("base %s against upstream %s is newer: %s", (base, tag, expected) => {
    expect(isNewerStableRelease(base, tag)).toBe(expected);
  });
});
