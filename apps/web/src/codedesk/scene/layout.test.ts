import { DEFAULT_LOOK } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { HOMES } from "../art/home/index.ts";
import { wallPoint } from "../art/pixels.ts";
import { clockOf } from "../art/roomArt.ts";
import { iso } from "../model/geometry.ts";
import { HOME_LAYOUT, PROJECT_LAYOUT } from "../model/layouts.ts";
import type { HomeRoom, ProjectRoom, Room } from "../model/office.ts";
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
  ambiance: "office",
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
  it("walks out through the door of the room zoomed into, not in the overview", () => {
    const door = PROJECT_LAYOUT.door!;
    const [x, y] = wallPoint("left", (door.a0 + door.a1) / 2, door.height / 2);
    expect(targetAt({ x, y }, placed, sceneTargets(placed, noActors, true), true)).toEqual({
      kind: "door",
      roomKey: "env:app",
    });
    expect(targetAt({ x, y }, placed, sceneTargets(placed, noActors, false), false)).toEqual({
      kind: "room",
      roomKey: "env:app",
    });
  });

  it("misses the door beside it on the wall", () => {
    const door = PROJECT_LAYOUT.door!;
    const [x, y] = wallPoint("left", door.a0 - 10, door.height / 2);
    expect(targetAt({ x, y }, placed, sceneTargets(placed, noActors, true), true)).toBeNull();
  });

  it("opens the thread of the character clicked", () => {
    const feet = feetIn(placed[0]!, 0, undefined);
    const targets = sceneTargets(placed, noActors, true);
    expect(targetAt({ x: feet.x, y: feet.y - 8 }, placed, targets, true)).toEqual({
      kind: "thread",
      threadKey: "env:t1",
    });
  });

  it("starts a new thread in the room's project from a free desk, knowing which desk", () => {
    const desk = PROJECT_LAYOUT.desks[2]!;
    const targets = sceneTargets(placed, noActors, true);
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
    const targets = sceneTargets([{ room: empty, at: { x: 0, y: 0 } }], noActors, true);
    expect(targetAt(monitor, placed, targets, true)).toEqual({
      kind: "newThread",
      projectKey: "env:app",
      seat: 0,
    });
  });

  // Placed away from the origin, as in the overview: a box left at the room's own origin misses.
  const away = { x: 300, y: 40 };
  const home = (id: string): HomeRoom => ({
    kind: "home",
    key: `home:${id}`,
    home: id,
    layout: HOME_LAYOUT,
    slot: away,
    lightsOn: true,
  });

  it.each<Room>([room, ...Object.keys(HOMES).map(home)])(
    "tells the time from a click on the middle of $key's clock",
    (shown) => {
      const clock = clockOf(shown);
      const [x, y] = wallPoint(clock.wall, clock.a, clock.z);
      const placedAway = [{ room: shown, at: away }];
      const targets = sceneTargets(placedAway, noActors, false);
      expect(targetAt({ x: x + away.x, y: y + away.y }, placedAway, targets, false)).toEqual({
        kind: "clock",
        roomKey: shown.key,
      });
    },
  );

  it("starts a new thread in the room's project from a free desk in the overview too", () => {
    const desk = PROJECT_LAYOUT.desks[2]!;
    const placedAway = [{ room, at: away }];
    const targets = sceneTargets(placedAway, noActors, false);
    const monitor = iso(desk.u + 6, desk.v + 10, 27);
    expect(
      targetAt({ x: monitor.x + away.x, y: monitor.y + away.y }, placedAway, targets, false),
    ).toEqual({ kind: "newThread", projectKey: "env:app", seat: 2 });
  });

  // The office's whiteboard hangs on the right wall, from 74 to 122 along it and 46 to 86 up.
  const whiteboard = wallPoint("right", 98, 66);

  it.each([true, false])("opens the board from a click on a room's board, zoomed: %s", (zoomed) => {
    const placedAway = [{ room, at: away }];
    const targets = sceneTargets(placedAway, noActors, zoomed, null, true);
    const [x, y] = whiteboard;
    expect(targetAt({ x: x + away.x, y: y + away.y }, placedAway, targets, zoomed)).toEqual({
      kind: "board",
      roomKey: "env:app",
    });
  });

  it("leaves the board alone without the Kanban board", () => {
    const placedAway = [{ room, at: away }];
    const targets = sceneTargets(placedAway, noActors, true);
    const [x, y] = whiteboard;
    expect(targetAt({ x: x + away.x, y: y + away.y }, placedAway, targets, true)).toBeNull();
  });

  it("opens a terminal from a click on the user's screen at home", () => {
    const placedAway = [{ room: home("studio"), at: away }];
    const targets = sceneTargets(placedAway, noActors, false);
    const screen = iso(57, 11, 27);
    expect(
      targetAt({ x: screen.x + away.x, y: screen.y + away.y }, placedAway, targets, false),
    ).toEqual({ kind: "pc" });
  });
});
