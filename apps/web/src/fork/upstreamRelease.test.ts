import { describe, expect, it } from "vite-plus/test";

import { isNewerStableRelease, tagToAutoStart } from "./upstreamRelease";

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

describe("tagToAutoStart", () => {
  const ready = {
    enabled: true,
    autoStart: true,
    hasProject: true,
    newerTag: "v0.0.6",
    startedTag: undefined,
  };

  it("starts the detected release", () => {
    expect(tagToAutoStart(ready)).toBe("v0.0.6");
  });

  it("starts a newer release after an older one was started", () => {
    expect(tagToAutoStart({ ...ready, startedTag: "v0.0.5" })).toBe("v0.0.6");
  });

  it.each([
    ["already started", { startedTag: "v0.0.6" }],
    ["no newer release", { newerTag: null }],
    ["no project", { hasProject: false }],
    ["automatic start off", { autoStart: false }],
    ["extension off", { enabled: false }],
  ])("does not start when %s", (_name, override) => {
    expect(tagToAutoStart({ ...ready, ...override })).toBeNull();
  });
});
