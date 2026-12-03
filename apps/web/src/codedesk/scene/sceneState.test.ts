import { DEFAULT_LOOK } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { PROJECT_LAYOUT } from "../model/layouts.ts";
import type { Office } from "../model/office.ts";
import type { CharacterState } from "../model/presence.ts";
import { createSceneState } from "./sceneState.ts";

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
  // The frame loop runs while the step says something moves: an idle office must let it stop.
  it("lets the loop stop once nobody walks and nobody works", () => {
    const office = officeWith(["idle", "finished", "sleeping", "permission"]);
    expect(createSceneState().step(office, 100, false, 0).animating).toBe(false);
  });

  it("keeps the loop running while someone types at their desk", () => {
    const office = officeWith(["idle", "working"]);
    expect(createSceneState().step(office, 100, false, 0).animating).toBe(true);
  });

  // A full repaint per tick while someone types for minutes is the cost this guards against.
  it("asks for a repaint only when a typing hand changes, not every tick", () => {
    const scene = createSceneState();
    const office = officeWith(["working"]);
    const TICK_MS = 1000 / 15;
    let repaints = 0;
    for (let tick = 1; tick <= 45; tick++) {
      if (scene.step(office, TICK_MS, false, tick * TICK_MS).dirty) repaints++;
    }
    // Three seconds of ticks, a hand change every 300 ms: ten changes (plus the first frame).
    expect(repaints).toBeGreaterThanOrEqual(10);
    expect(repaints).toBeLessThanOrEqual(11);
  });

  it("never animates under reduced motion", () => {
    const scene = createSceneState();
    scene.step(officeWith([]), 100, true, 0);
    expect(scene.step(officeWith(["working", "working"]), 100, true, 0).animating).toBe(false);
  });
});
