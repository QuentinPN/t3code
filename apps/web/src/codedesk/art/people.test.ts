import { describe, expect, it } from "vite-plus/test";

import type { CharacterState } from "../model/presence.ts";
import type { Pose } from "./people-hd/sprite.ts";
import { poseOf, type Motion } from "./people.ts";

const seated: Motion = {
  direction: "up-right",
  walked: null,
  time: 0,
  key: "env:t1",
  since: Number.NEGATIVE_INFINITY,
  atDesk: true,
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

  it("moves the hands of a working character only", () => {
    expect(stepsOver("working")).toEqual(new Set([0, 1]));
    expect(stepsOver("permission")).toEqual(new Set([0]));
    expect(stepsOver("idle")).toEqual(new Set([0]));
  });

  it("holds the hands still under reduced motion", () => {
    expect(stepsOver("working", { ...seated, reducedMotion: true })).toEqual(new Set([0]));
  });
});

describe("poseOf over an hour", () => {
  const HOUR = 3_600_000;
  /** Every distinct pose a seated character shows over an hour, looked at every 100 ms. */
  const posesOver = (state: CharacterState, motion: Motion = seated) => {
    const seen = new Map<string, Pose>();
    for (let time = 0; time < HOUR; time += 100) {
      const pose = poseOf(state, { ...motion, time });
      seen.set(JSON.stringify(pose), pose);
    }
    return [...seen.values()];
  };

  it("lets an idle character breathe, blink, glance aside, sip and stretch", () => {
    const poses = posesOver("idle");
    expect(new Set(poses.map(({ gesture }) => gesture))).toEqual(
      new Set(["none", "sipping", "stretching"]),
    );
    expect(new Set(poses.map(({ direction }) => direction))).toEqual(
      new Set(["up-right", "up-left"]),
    );
    expect(poses.some(({ blinking }) => blinking)).toBe(true);
    expect(poses.some(({ breathing }) => breathing)).toBe(true);
  });

  // An idle gesture over a raised hand would hide that the thread waits on the user.
  it("never puts an idle gesture over a hand raised for the user", () => {
    const poses = posesOver("permission");
    expect(
      poses.every(({ gesture, direction }) => gesture === "raising" && direction === "up-right"),
    ).toBe(true);
  });

  it("holds every character in one still pose under reduced motion", () => {
    for (const state of ["idle", "sleeping", "working"] as const) {
      const poses = posesOver(state, { ...seated, reducedMotion: true });
      expect(poses).toHaveLength(1);
      expect(poses[0]).toMatchObject({ direction: "up-right", blinking: false, breathing: false });
    }
  });
});
