import { describe, expect, it } from "vite-plus/test";

import type { CharacterState } from "../model/presence.ts";
import { poseOf, type Motion } from "./people.ts";

const seated: Motion = {
  direction: "up-right",
  walked: null,
  time: 0,
  key: "env:t1",
  reducedMotion: false,
};

/** The steps a seated character shows over two seconds, looked at every 50 ms. */
const stepsOver = (state: CharacterState, motion: Motion = seated) =>
  new Set(
    Array.from({ length: 40 }, (_, tick) => poseOf(state, { ...motion, time: tick * 50 }).step),
  );

describe("poseOf", () => {
  it.each([
    ["working", { gesture: "typing", smiling: false, asleep: false }],
    ["permission", { gesture: "raising", smiling: false, asleep: false }],
    ["question", { gesture: "raising", smiling: false, asleep: false }],
    ["error", { gesture: "none", smiling: false, asleep: false }],
    ["finished", { gesture: "none", smiling: true, asleep: false }],
    ["idle", { gesture: "none", smiling: false, asleep: false }],
    ["sleeping", { gesture: "none", smiling: false, asleep: true }],
    ["resting", { gesture: "none", smiling: false, asleep: true }],
  ] as const)("seats a %s character as its state shows", (state, expected) => {
    expect(poseOf(state, seated)).toMatchObject({ posture: "sit", ...expected });
  });

  it("walks whatever the state while on its way, stepping as it goes", () => {
    const walking = (walked: number) => poseOf("working", { ...seated, walked });
    expect(walking(0)).toMatchObject({ posture: "walk", gesture: "none", asleep: false });
    expect(walking(0).step).not.toBe(walking(0.5).step);
  });

  // Only a working character moves while seated: any other pose changing over time would keep the
  // frame loop busy for nothing.
  it("moves the hands of a working character only", () => {
    expect(stepsOver("working")).toEqual(new Set([0, 1]));
    expect(stepsOver("permission")).toEqual(new Set([0]));
    expect(stepsOver("idle")).toEqual(new Set([0]));
  });

  it("holds the hands still under reduced motion", () => {
    expect(stepsOver("working", { ...seated, reducedMotion: true })).toEqual(new Set([0]));
  });
});
