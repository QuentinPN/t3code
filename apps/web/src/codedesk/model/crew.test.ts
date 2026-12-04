import {
  DEFAULT_CODEDESK_PROFILE,
  DEFAULT_LOOK,
  type CodeDeskProfile,
  type CrewMember,
} from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { assignMember, castLabel, removeMember, resolveCast, type CastInput } from "./crew.ts";

const member = (id: string, extra: Partial<CrewMember> = {}): CrewMember => ({
  id,
  name: id.toUpperCase(),
  look: { ...DEFAULT_LOOK, topColor: "#c94f4f" },
  ...extra,
});
const ME = member("me", { self: true });
const ADA = member("ada");
const BOB = member("bob");

/** Threads created in the order given. */
const threads = (...keys: string[]) => keys.map((key, index) => ({ key, createdAt: index }));

const cast = (input: CastInput) => {
  const { castByThread, assignmentsToPersist } = resolveCast(input);
  return {
    members: Object.fromEntries(
      [...castByThread].map(([key, entry]) => [key, entry.memberId ?? null]),
    ),
    assignmentsToPersist,
  };
};

const profile = (assignments: Record<string, string>): CodeDeskProfile => ({
  ...DEFAULT_CODEDESK_PROFILE,
  crew: [ME, ADA, BOB],
  assignments,
});

describe("castLabel", () => {
  it("puts the character's name before the thread's task", () => {
    expect(castLabel({ name: "Bob", title: "API integration" })).toBe("Bob · API integration");
    expect(castLabel({ title: "API integration" })).toBe("API integration");
  });
});

describe("resolveCast", () => {
  it("gives threads without a member the free members in team order, never the user", () => {
    const result = cast({
      crew: [ME, ADA, BOB],
      assignments: {},
      presentThreads: threads("e:t1", "e:t2"),
    });

    expect(result.members).toEqual({ "e:t1": "ada", "e:t2": "bob" });
    expect(result.assignmentsToPersist).toEqual({ "e:t1": "ada", "e:t2": "bob" });
  });

  it("hands free members out by thread creation, whatever the list order", () => {
    const result = cast({
      crew: [ADA, BOB],
      assignments: {},
      presentThreads: [
        { key: "e:young", createdAt: 20 },
        { key: "e:b-old", createdAt: 10 },
        { key: "e:a-old", createdAt: 10 },
      ],
    });

    expect(result.members).toEqual({ "e:a-old": "ada", "e:b-old": "bob", "e:young": null });
  });

  it("shows the member's name and look on its thread", () => {
    const entry = resolveCast({
      crew: [ADA],
      assignments: {},
      presentThreads: threads("e:t1"),
    }).castByThread.get("e:t1");

    expect(entry).toEqual({ memberId: "ada", name: "ADA", look: ADA.look });
  });

  it("makes a thread a stranger, the same each time, when no member is free", () => {
    const input = { crew: [ME, ADA], assignments: {}, presentThreads: threads("e:t1", "e:t2") };

    const first = resolveCast(input).castByThread.get("e:t2");
    const again = resolveCast(input).castByThread.get("e:t2");

    expect(first?.memberId).toBeUndefined();
    expect(first?.name).toBeTruthy();
    expect(first?.look).not.toEqual(ADA.look);
    expect(again).toEqual(first);
  });

  it("names every stranger differently, never after a team member", () => {
    const keys = Array.from({ length: 80 }, (_, index) => `e:t${index}`);
    const crew = [member("me", { name: "Bob", self: true }), member("ada", { name: "Jean" })];

    const names = [
      ...resolveCast({
        crew,
        assignments: {},
        presentThreads: threads(...keys),
      }).castByThread.values(),
    ]
      .filter((entry) => entry.memberId === undefined)
      .map((entry) => entry.name);

    expect(names).toHaveLength(79);
    expect(new Set(names).size).toBe(79);
    expect(names).not.toContain("Bob");
    expect(names).not.toContain("Jean");
  });

  it("keeps an older stranger's name when a newer thread arrives", () => {
    const before = resolveCast({ crew: [], assignments: {}, presentThreads: threads("e:old") });
    const after = resolveCast({
      crew: [],
      assignments: {},
      presentThreads: [...threads("e:old"), { key: "e:new", createdAt: 5 }],
    });

    expect(after.castByThread.get("e:old")?.name).toBe(before.castByThread.get("e:old")?.name);
  });

  it("changes nothing on a second run over the assignments it asked to persist", () => {
    const crew = [ADA, BOB];
    const presentThreads = threads("e:t1", "e:t2", "e:t3");
    const first = resolveCast({ crew, assignments: {}, presentThreads });

    const second = resolveCast({
      crew,
      assignments: first.assignmentsToPersist ?? {},
      presentThreads,
    });

    expect(second.assignmentsToPersist).toBeNull();
    expect(second.castByThread).toEqual(first.castByThread);
  });

  it("keeps a thread's member even when a member earlier in the team is free", () => {
    const result = cast({
      crew: [ADA, BOB],
      assignments: { "e:t1": "bob" },
      presentThreads: threads("e:t1"),
    });

    expect(result.members).toEqual({ "e:t1": "bob" });
    expect(result.assignmentsToPersist).toBeNull();
  });

  it("ignores an assignment to the user and drops it", () => {
    const result = cast({
      crew: [ME, ADA],
      assignments: { "e:t1": "me" },
      presentThreads: threads("e:t1"),
    });

    expect(result.members).toEqual({ "e:t1": "ada" });
    expect(result.assignmentsToPersist).toEqual({ "e:t1": "ada" });
  });

  it("counts a member assigned only to an absent thread as free", () => {
    const result = cast({
      crew: [ADA],
      assignments: { "e:away": "ada" },
      presentThreads: threads("e:t1"),
    });

    expect(result.members).toEqual({ "e:t1": "ada" });
    expect(result.assignmentsToPersist).toEqual({ "e:away": "ada", "e:t1": "ada" });
  });

  it("gives a returning thread its member back when the member is still free", () => {
    const result = cast({
      crew: [ADA, BOB],
      assignments: { "e:back": "bob" },
      presentThreads: threads("e:other", "e:back"),
    });

    expect(result.members).toEqual({ "e:other": "ada", "e:back": "bob" });
  });

  it("re-resolves a returning thread whose member took another thread meanwhile", () => {
    const crew = [ADA, BOB];
    const whileAway = resolveCast({
      crew,
      assignments: { "e:back": "ada" },
      presentThreads: threads("e:new"),
    });

    const result = cast({
      crew,
      assignments: whileAway.assignmentsToPersist ?? {},
      presentThreads: threads("e:back", "e:new"),
    });

    expect(result.members).toEqual({ "e:new": "ada", "e:back": "bob" });
  });

  it("drops assignments to threads gone from a loaded environment, keeps the others", () => {
    const result = cast({
      crew: [ADA, BOB],
      assignments: { "live:deleted": "ada", "live:away": "bob", "offline:t1": "ada" },
      presentThreads: [],
      known: { environmentIds: new Set(["live"]), threadKeys: new Set(["live:away"]) },
    });

    expect(result.assignmentsToPersist).toEqual({ "live:away": "bob", "offline:t1": "ada" });
  });

  it("re-resolves a thread whose member left the team", () => {
    const result = cast({
      crew: [BOB],
      assignments: { "e:t1": "gone" },
      presentThreads: threads("e:t1"),
    });

    expect(result.members).toEqual({ "e:t1": "bob" });
    expect(result.assignmentsToPersist).toEqual({ "e:t1": "bob" });
  });
});

describe("assignMember", () => {
  it("moves the member to the thread and lets its previous thread fall back", () => {
    const after = assignMember(profile({ "e:t1": "ada", "e:t2": "bob" }), "ada", "e:t2", [
      "e:t1",
      "e:t2",
    ]);

    expect(cast({ ...after, presentThreads: threads("e:t1", "e:t2") }).members).toEqual({
      "e:t1": "bob",
      "e:t2": "ada",
    });
  });

  it("wins over an absent thread naming the same member when that thread returns", () => {
    const after = assignMember(profile({ "e:away": "ada" }), "ada", "e:t1", ["e:t1"]);

    expect(cast({ ...after, presentThreads: threads("e:away", "e:t1") }).members).toEqual({
      "e:away": "bob",
      "e:t1": "ada",
    });
  });

  it("wins when it reassigns a thread to a member it held before", () => {
    const moved = assignMember(profile({ "e:t1": "ada", "e:away": "ada" }), "bob", "e:t1", [
      "e:t1",
    ]);
    const back = assignMember(moved, "ada", "e:t1", ["e:t1"]);

    expect(cast({ ...back, presentThreads: threads("e:away", "e:t1") }).members).toEqual({
      "e:away": "bob",
      "e:t1": "ada",
    });
  });

  it.each(["me", "unknown"])("refuses to put %s on a thread", (memberId) => {
    const before = profile({ "e:t1": "ada" });

    expect(assignMember(before, memberId, "e:t1", ["e:t1"])).toBe(before);
  });
});

describe("removeMember", () => {
  it("removes the member and its assignments", () => {
    const after = removeMember(
      {
        ...DEFAULT_CODEDESK_PROFILE,
        crew: [ADA, BOB],
        assignments: { "e:t1": "ada", "e:t2": "bob" },
      },
      "ada",
    );

    expect(after).toEqual({
      ...DEFAULT_CODEDESK_PROFILE,
      crew: [BOB],
      assignments: { "e:t2": "bob" },
    });
  });
});
