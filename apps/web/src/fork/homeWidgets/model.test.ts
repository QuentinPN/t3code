import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { buildHomeModel, hourlyActivity, type HomeThread } from "./model";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-03T15:30:00");

let sequence = 0;
function thread(overrides: Partial<HomeThread> & Pick<HomeThread, "status">): HomeThread {
  sequence += 1;
  const id = `thread-${sequence}`;
  const updatedAtMs = overrides.updatedAtMs ?? NOW - sequence * 1000;
  return {
    key: id,
    ref: scopeThreadRef(EnvironmentId.make("env"), ThreadId.make(id)),
    projectKey: "env/project",
    title: id,
    ask: null,
    updatedAt: new Date(updatedAtMs).toISOString(),
    updatedAtMs,
    parentKey: null,
    ...overrides,
  };
}

describe("buildHomeModel", () => {
  it("counts a working subagent but leaves its other states to its owner", () => {
    const owner = thread({ status: "needs-you", ask: "approval" });
    const model = buildHomeModel([
      owner,
      thread({ status: "working", parentKey: owner.key }),
      thread({ status: "needs-you", ask: "approval", parentKey: owner.key }),
      thread({ status: "failed", parentKey: owner.key }),
    ]);
    expect(model.counters.working.count).toBe(1);
    expect(model.counters.needs.count).toBe(1);
    expect(model.counters.failed.count).toBe(0);
    expect(model.needsYou).toEqual([owner]);
  });

  it("opens the most recently updated thread of a counter", () => {
    const older = thread({ status: "waiting", updatedAtMs: NOW - 5 * HOUR });
    const newer = thread({ status: "waiting", updatedAtMs: NOW - HOUR });
    const model = buildHomeModel([older, newer]);
    expect(model.counters.waiting).toEqual({ count: 2, latest: newer });
    expect(model.counters.working.latest).toBeNull();
  });

  it("lists at most five waiting threads and six recent ones, newest first", () => {
    const needing = Array.from({ length: 7 }, (_, i) =>
      thread({ status: "needs-you", ask: "input", updatedAtMs: NOW - i * HOUR }),
    );
    const model = buildHomeModel(needing);
    expect(model.needsYou.map((item) => item.key)).toEqual(
      needing.slice(0, 5).map((item) => item.key),
    );
    expect(model.recent.map((item) => item.key)).toEqual(
      needing.slice(0, 6).map((item) => item.key),
    );
  });

  it("shows a working owner with the count of its working subagents only", () => {
    const owner = thread({ status: "working" });
    const waiting = thread({ status: "waiting" });
    const model = buildHomeModel([
      owner,
      waiting,
      thread({ status: "working", parentKey: owner.key }),
      thread({ status: "working", parentKey: owner.key }),
      thread({ status: "ready", parentKey: owner.key }),
      thread({ status: "ready" }),
    ]);
    expect(model.active).toEqual([
      { thread: owner, subagents: 2 },
      { thread: waiting, subagents: 0 },
    ]);
    expect(model.recent.some((item) => item.parentKey !== null)).toBe(false);
  });
});

describe("hourlyActivity", () => {
  it("puts the current hour last and counts only updates since local midnight as today", () => {
    const activity = hourlyActivity(
      [
        thread({ status: "ready", updatedAtMs: NOW - 10 * 60_000 }),
        thread({ status: "ready", updatedAtMs: NOW - 2 * HOUR - 1 }),
        thread({ status: "ready", updatedAtMs: NOW - 20 * HOUR }),
        thread({ status: "ready", updatedAtMs: NOW - 30 * HOUR }),
      ],
      NOW,
    );
    expect(activity.buckets[23]).toBe(1);
    expect(activity.buckets[21]).toBe(1);
    expect(activity.buckets[3]).toBe(1);
    expect(activity.total).toBe(3);
    // 15:30 now: the one 20 hours back is yesterday.
    expect(activity.today).toBe(2);
  });

  it("ignores subagents and updates dated after now", () => {
    const owner = thread({ status: "ready" });
    const activity = hourlyActivity(
      [
        owner,
        thread({ status: "working", parentKey: owner.key }),
        thread({ status: "ready", updatedAtMs: NOW + HOUR }),
      ],
      NOW,
    );
    expect(activity.total).toBe(1);
  });
});
