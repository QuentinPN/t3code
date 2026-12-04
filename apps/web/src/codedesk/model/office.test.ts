import { describe, expect, it } from "vite-plus/test";

import { ROOM_BOX } from "./geometry.ts";
import { buildOffice, shownOffice, type Office, type ProjectRoom, type Room } from "./office.ts";
import type { ThreadInput } from "./presence.ts";

const NOW = Date.UTC(2026, 11, 3, 12);
const MINUTE = 60_000;

const thread = (key: string, projectKey: string, overrides: Partial<ThreadInput> = {}) => ({
  key,
  projectKey,
  title: key,
  working: true,
  pendingApproval: false,
  pendingUserInput: false,
  failedUnseen: false,
  finishedUnseen: false,
  archived: false,
  settled: false,
  snoozedUntil: null,
  lastActivityAt: NOW,
  ...overrides,
});

const projectRoom = (office: Office, key: string): ProjectRoom | undefined =>
  office.rooms.find((room): room is ProjectRoom => room.kind === "project" && room.key === key);
const roomOfKind = <K extends Room["kind"]>(office: Office, kind: K) =>
  office.rooms.find((room): room is Extract<Room, { kind: K }> => room.kind === kind);
const seatsOf = (room: { characters: readonly { key: string; seat: number }[] } | undefined) =>
  new Map(room?.characters.map(({ key, seat }) => [key, seat]));

const APP = { key: "env:app", label: "App" };
const API = { key: "env:api", label: "Api" };

describe("buildOffice", () => {
  it("gives each project with present threads a lit room and leaves out the others", () => {
    const office = buildOffice({
      projects: [APP, API],
      threads: [thread("env:t1", APP.key), thread("env:t2", API.key, { archived: true })],
      now: NOW,
    });
    expect(office.rooms.map((room) => room.key)).toEqual(["home", APP.key, "lounge"]);
    expect(projectRoom(office, APP.key)?.lightsOn).toBe(true);
    expect(projectRoom(office, APP.key)?.characters.map(({ key }) => key)).toEqual(["env:t1"]);
  });

  it("seats four threads at distinct desks and counts the rest as overflow", () => {
    const threads = Array.from({ length: 6 }, (_, index) =>
      thread(`env:t${index}`, APP.key, { lastActivityAt: NOW - index * MINUTE }),
    );
    const room = projectRoom(buildOffice({ projects: [APP], threads, now: NOW }), APP.key);
    expect(room?.characters.map(({ key }) => key)).toEqual([
      "env:t0",
      "env:t1",
      "env:t2",
      "env:t3",
    ]);
    expect(new Set(room?.characters.map(({ seat }) => seat))).toEqual(new Set([0, 1, 2, 3]));
    expect(room?.overflow).toBe(2);
  });

  it("gives a desk to a thread waiting on the user before older idle ones", () => {
    const idle = Array.from({ length: 4 }, (_, index) =>
      thread(`env:idle${index}`, APP.key, { working: false }),
    );
    const asking = thread("env:asking", APP.key, {
      working: false,
      pendingApproval: true,
      lastActivityAt: NOW - 30 * MINUTE,
    });
    const room = projectRoom(
      buildOffice({ projects: [APP], threads: [...idle, asking], now: NOW }),
      APP.key,
    );
    expect(room?.characters.some(({ key }) => key === "env:asking")).toBe(true);
    expect(room?.overflow).toBe(1);
  });

  it("keeps a pinned project's room with its lights off when no thread is there", () => {
    const office = buildOffice({
      projects: [APP],
      threads: [],
      now: NOW,
      pinnedProjectKeys: new Set([APP.key]),
    });
    expect(projectRoom(office, APP.key)).toMatchObject({
      pinned: true,
      lightsOn: false,
      characters: [],
      overflow: 0,
    });
  });

  it("sends snoozed threads to the lounge and not to their project's desks", () => {
    const office = buildOffice({
      projects: [APP],
      threads: [thread("env:nap", APP.key, { snoozedUntil: NOW + MINUTE })],
      now: NOW,
    });
    const lounge = roomOfKind(office, "lounge");
    expect(lounge?.characters.map(({ key, state }) => [key, state])).toEqual([
      ["env:nap", "resting"],
    ]);
    expect(lounge?.lightsOn).toBe(true);
    expect(projectRoom(office, APP.key)).toMatchObject({ characters: [], lightsOn: false });
  });

  it("keeps everyone's seat across rebuilds while others come, go and change order", () => {
    const keys = ["env:a", "env:b", "env:c", "env:d"];
    const first = buildOffice({
      projects: [APP],
      threads: keys.map((key, index) =>
        thread(key, APP.key, { lastActivityAt: NOW - index * MINUTE }),
      ),
      now: NOW,
    });
    const stayed = ["env:a", "env:b", "env:d"];
    const second = buildOffice({
      projects: [APP],
      threads: [...stayed, "env:e"].map((key, index) =>
        thread(key, APP.key, { lastActivityAt: NOW + index * MINUTE }),
      ),
      now: NOW + 4 * MINUTE,
      previous: first,
    });
    const before = seatsOf(projectRoom(first, APP.key));
    const after = seatsOf(projectRoom(second, APP.key));
    for (const key of stayed) expect(after.get(key), key).toBe(before.get(key));
    expect(after.get("env:e")).toBe(before.get("env:c"));
  });

  it("keeps the same project id in two environments in two rooms of their own", () => {
    const local = { key: "local:p1", label: "App" };
    const remote = { key: "remote:p1", label: "App" };
    const office = buildOffice({
      projects: [local, remote],
      threads: [thread("local:t1", local.key), thread("remote:t1", remote.key)],
      now: NOW,
    });
    expect(projectRoom(office, local.key)?.characters.map(({ key }) => key)).toEqual(["local:t1"]);
    expect(projectRoom(office, remote.key)?.characters.map(({ key }) => key)).toEqual([
      "remote:t1",
    ]);
  });

  it("puts home in the middle slot and keeps every room inside the overview", () => {
    const projects = Array.from({ length: 7 }, (_, index) => ({
      key: `env:p${index}`,
      label: `P${index}`,
    }));
    const office = buildOffice({
      projects,
      threads: projects.map((project) => thread(`${project.key}-t`, project.key)),
      now: NOW,
    });
    const home = roomOfKind(office, "home");
    const others = office.rooms.filter((room) => room.kind !== "home").map(({ slot }) => slot);
    expect(home).toBeDefined();
    if (!home) return;
    expect(
      others.some((slot) => slot.x < home.slot.x) && others.some((slot) => slot.x > home.slot.x),
    ).toBe(true);
    expect(
      others.some((slot) => slot.y < home.slot.y) && others.some((slot) => slot.y > home.slot.y),
    ).toBe(true);
    expect(new Set(office.rooms.map(({ slot }) => `${slot.x},${slot.y}`)).size).toBe(
      office.rooms.length,
    );
    for (const { slot } of office.rooms) {
      expect(slot.x).toBeGreaterThanOrEqual(0);
      expect(slot.y).toBeGreaterThanOrEqual(0);
      expect(slot.x + ROOM_BOX.width).toBeLessThanOrEqual(office.width);
      expect(slot.y + ROOM_BOX.height).toBeLessThanOrEqual(office.height);
    }
  });
});

describe("pinned rooms", () => {
  const ZED = { key: "env:zed", label: "Zed" };

  it("lays out pinned rooms before the others, each group by label", () => {
    const office = buildOffice({
      projects: [APP, API, ZED],
      threads: [APP, API, ZED].map((project) => thread(`${project.key}-t`, project.key)),
      now: NOW,
      pinnedProjectKeys: new Set([ZED.key, APP.key]),
    });
    expect(office.rooms.map(({ key }) => key)).toEqual([
      "home",
      APP.key,
      ZED.key,
      API.key,
      "lounge",
    ]);
  });

  it("shows only pinned project rooms, with home and the lounge, inside a smaller overview", () => {
    const office = buildOffice({
      projects: [APP, API, ZED],
      threads: [APP, API, ZED].map((project) => thread(`${project.key}-t`, project.key)),
      now: NOW,
      pinnedProjectKeys: new Set([API.key]),
    });
    const shown = shownOffice(office, true);
    expect(shown.rooms.map(({ key }) => key)).toEqual(["home", API.key, "lounge"]);
    expect(shown.width * shown.height).toBeLessThan(office.width * office.height);
    for (const { slot } of shown.rooms) {
      expect(slot.x + ROOM_BOX.width).toBeLessThanOrEqual(shown.width);
      expect(slot.y + ROOM_BOX.height).toBeLessThanOrEqual(shown.height);
    }
  });
});

describe("chosen seats", () => {
  const twoThreads = [thread("env:a", APP.key), thread("env:b", APP.key)];

  it("moves a thread to the free desk it was dragged to, the others keeping theirs", () => {
    const first = buildOffice({ projects: [APP], threads: twoThreads, now: NOW });
    const before = seatsOf(projectRoom(first, APP.key));
    const free = [0, 1, 2, 3].find((seat) => ![...before.values()].includes(seat));
    if (free === undefined) throw new Error("no free desk");

    const second = buildOffice({
      projects: [APP],
      threads: twoThreads,
      now: NOW,
      previous: first,
      chosenSeats: { "env:a": { roomKey: APP.key, seat: free } },
    });

    expect(seatsOf(projectRoom(second, APP.key))).toEqual(
      new Map([
        ["env:a", free],
        ["env:b", before.get("env:b")],
      ]),
    );
  });

  it("seats a thread as usual when its chosen desk is held by another", () => {
    const first = buildOffice({ projects: [APP], threads: [thread("env:b", APP.key)], now: NOW });
    const held = seatsOf(projectRoom(first, APP.key)).get("env:b");

    const second = buildOffice({
      projects: [APP],
      threads: twoThreads,
      now: NOW,
      previous: first,
      chosenSeats: { "env:a": { roomKey: APP.key, seat: held ?? 0 } },
    });
    const after = seatsOf(projectRoom(second, APP.key));

    expect(after.get("env:b")).toBe(held);
    expect(after.get("env:a")).not.toBe(held);
  });

  it("ignores a chosen desk of another room or one the room does not have", () => {
    const plain = seatsOf(
      projectRoom(buildOffice({ projects: [APP], threads: twoThreads, now: NOW }), APP.key),
    );
    for (const chosen of [
      { roomKey: API.key, seat: 3 },
      { roomKey: APP.key, seat: 9 },
    ]) {
      const office = buildOffice({
        projects: [APP],
        threads: twoThreads,
        now: NOW,
        chosenSeats: { "env:a": chosen },
      });
      expect(seatsOf(projectRoom(office, APP.key))).toEqual(plain);
    }
  });
});
