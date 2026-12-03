import { describe, expect, it } from "@effect/vitest";

import { tagToLaunch } from "./ForkUpstreamUpdater.ts";

const ready = {
  settings: { autoStart: true, projectId: "project-1", startedTag: "" },
  serverVersion: "0.0.5-fork.3",
  latestTag: "v0.0.6",
};

describe("tagToLaunch", () => {
  it("starts a newer upstream release", () => {
    expect(tagToLaunch(ready)).toBe("v0.0.6");
  });

  it("starts a newer release after an older one was started", () => {
    expect(tagToLaunch({ ...ready, settings: { ...ready.settings, startedTag: "v0.0.5" } })).toBe(
      "v0.0.6",
    );
  });

  it.each([
    ["the release was already started", { settings: { ...ready.settings, startedTag: "v0.0.6" } }],
    ["the fork is already on that release", { serverVersion: "0.0.6-fork.1" }],
    ["the release could not be fetched", { latestTag: null }],
    ["no project is chosen", { settings: { ...ready.settings, projectId: "" } }],
    ["automatic start is off", { settings: { ...ready.settings, autoStart: false } }],
  ])("does not start when %s", (_name, override) => {
    expect(tagToLaunch({ ...ready, ...override })).toBeNull();
  });
});
