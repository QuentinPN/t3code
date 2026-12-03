import { DEFAULT_LOOK } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { PROJECT_LAYOUT } from "../model/layouts.ts";
import type { Office } from "../model/office.ts";
import type { CharacterState } from "../model/presence.ts";
import { createSceneState, nextOffice } from "./sceneState.ts";

const officeWith = (states: readonly CharacterState[]): Office => ({
  width: 272,
  height: 242,
  rooms: [
    {
      kind: "project",
      key: "env:app",
      layout: PROJECT_LAYOUT,
      slot: { x: 0, y: 0 },
      lightsOn: true,
      label: "App",
      pinned: false,
      ambiance: "office",
      overflow: 0,
      characters: states.map((state, seat) => ({
        key: `env:t${seat}`,
        projectKey: "env:app",
        title: `Thread ${seat}`,
        state,
        seat,
        look: DEFAULT_LOOK,
      })),
    },
  ],
});

describe("the scene's animation step", () => {
  // The frame loop repaints for as long as the step says the scene lives: an empty office must
  // let it stop.
  it("lets the loop stop once nobody is in the office, the last one walked out", () => {
    const scene = createSceneState();
    scene.step(officeWith(["idle"]), 100, false, 0, null);
    expect(scene.step(officeWith([]), 100, false, 100, null)).toBe(true);
    expect(scene.step(officeWith([]), 60_000, false, 60_100, null)).toBe(false);
  });

  it("keeps the scene living while anyone is there, even asleep", () => {
    expect(createSceneState().step(officeWith(["sleeping"]), 100, false, 0, null)).toBe(true);
  });
});

describe("a room whose last thread leaves", () => {
  const APP = { key: "env:app", label: "App" };
  const working = {
    key: "env:t0",
    projectKey: APP.key,
    title: "Thread 0",
    working: true,
    pendingApproval: false,
    pendingUserInput: false,
    failedUnseen: false,
    finishedUnseen: false,
    archived: false,
    snoozedUntil: null,
    lastActivityAt: 0,
  };
  const roomKeys = (office: Office) => office.rooms.map(({ key }) => key);

  it("stays in its place while its last character walks out, then goes", () => {
    const scene = createSceneState();
    const before = nextOffice(null, { projects: [APP], threads: [working], now: 0 });
    scene.step(before.office, 100, false, 0, null);

    const archived = { projects: [APP], threads: [{ ...working, archived: true }], now: 0 };
    const leaving = nextOffice(before, archived, scene.occupied());
    expect(roomKeys(leaving.office)).toEqual(roomKeys(before.office));
    scene.step(leaving.office, 100, false, 100, null);
    expect(scene.actors.get("env:t0")?.leaving).toBe(true);

    scene.step(leaving.office, 60_000, false, 60_100, null);
    expect(roomKeys(nextOffice(leaving, archived, scene.occupied()).office)).toEqual([
      "home",
      "lounge",
    ]);
  });
});
