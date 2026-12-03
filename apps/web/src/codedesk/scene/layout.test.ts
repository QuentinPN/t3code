import { DEFAULT_LOOK } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { iso } from "../model/geometry.ts";
import { PROJECT_LAYOUT } from "../model/layouts.ts";
import type { ProjectRoom } from "../model/office.ts";
import type { Actor } from "./actors.ts";
import { deskBox, feetIn, sceneTargets, targetAt, type PlacedRoom } from "./layout.ts";

const room: ProjectRoom = {
  kind: "project",
  key: "env:app",
  layout: PROJECT_LAYOUT,
  slot: { x: 0, y: 0 },
  lightsOn: true,
  label: "App",
  pinned: false,
  overflow: 0,
  characters: [
    {
      key: "env:t1",
      projectKey: "env:app",
      title: "Fix login",
      state: "working",
      seat: 0,
      look: DEFAULT_LOOK,
    },
  ],
};
const placed: PlacedRoom[] = [{ room, at: { x: 0, y: 0 } }];
const noActors = new Map<string, Actor>();

describe("targetAt", () => {
  it("opens the thread of the character clicked", () => {
    const feet = feetIn(placed[0]!, 0, undefined);
    const targets = sceneTargets(placed, [room], noActors, true);
    expect(targetAt({ x: feet.x, y: feet.y - 8 }, placed, targets, true)).toEqual({
      kind: "thread",
      threadKey: "env:t1",
    });
  });

  it("starts a new thread in the room's project from a free desk, knowing which desk", () => {
    const desk = PROJECT_LAYOUT.desks[2]!;
    const targets = sceneTargets(placed, [room], noActors, true);
    const monitor = iso(desk.u + 6, desk.v + 10, 27);
    expect(targetAt(monitor, placed, targets, true)).toEqual({
      kind: "newThread",
      projectKey: "env:app",
      seat: 2,
    });
  });

  // Desks' boxes overlap on screen: the first desk's monitor lies in the next desk's box.
  it("picks the desk whose monitor is under the pointer, not the desk whose box covers it", () => {
    const empty: ProjectRoom = { ...room, characters: [] };
    const desk = PROJECT_LAYOUT.desks[0]!;
    const monitor = iso(desk.u + 21, desk.v + 6, 28);
    const next = deskBox(empty, 1, { x: 0, y: 0 });
    expect(next && monitor.x >= next.x && monitor.y >= next.y).toBe(true);
    const targets = sceneTargets([{ room: empty, at: { x: 0, y: 0 } }], [empty], noActors, true);
    expect(targetAt(monitor, placed, targets, true)).toEqual({
      kind: "newThread",
      projectKey: "env:app",
      seat: 0,
    });
  });
});
