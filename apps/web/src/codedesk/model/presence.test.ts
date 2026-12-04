import { describe, expect, it } from "vite-plus/test";

import {
  characterStateOf,
  GONE_AFTER_MS,
  SLEEPING_AFTER_MS,
  type ThreadInput,
} from "./presence.ts";

const NOW = Date.UTC(2026, 11, 3, 12);

const thread = (overrides: Partial<ThreadInput> = {}): ThreadInput => ({
  key: "env:thread",
  projectKey: "env:project",
  title: "Thread",
  working: false,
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

describe("characterStateOf", () => {
  it.each([
    ["working", { working: true }],
    ["permission", { pendingApproval: true }],
    ["question", { pendingUserInput: true }],
    ["error", { failedUnseen: true }],
    ["finished", { finishedUnseen: true }],
    ["resting", { snoozedUntil: NOW + 1 }],
    ["idle", {}],
  ] as const)("shows a thread as %s", (state, overrides) => {
    expect(characterStateOf(thread(overrides), NOW)).toBe(state);
  });

  it("puts an idle thread to sleep only once the sleeping threshold has passed", () => {
    const at = (idleFor: number) =>
      characterStateOf(thread({ lastActivityAt: NOW - idleFor }), NOW);
    expect(at(SLEEPING_AFTER_MS)).toBe("idle");
    expect(at(SLEEPING_AFTER_MS + 1)).toBe("sleeping");
  });

  it("hides a thread untouched for more than a day, but not one at exactly a day", () => {
    const at = (idleFor: number) =>
      characterStateOf(thread({ lastActivityAt: NOW - idleFor }), NOW);
    expect(at(GONE_AFTER_MS)).toBe("sleeping");
    expect(at(GONE_AFTER_MS + 1)).toBeNull();
  });

  it("keeps an old thread visible while it still needs the user", () => {
    const old = NOW - GONE_AFTER_MS - 1;
    expect(characterStateOf(thread({ lastActivityAt: old, finishedUnseen: true }), NOW)).toBe(
      "finished",
    );
    expect(characterStateOf(thread({ lastActivityAt: old, working: true }), NOW)).toBe("working");
  });

  it("hides an archived thread whatever else it is doing", () => {
    expect(
      characterStateOf(thread({ archived: true, working: true, pendingApproval: true }), NOW),
    ).toBeNull();
  });

  it("hides a settled thread, as the sidebar does", () => {
    expect(characterStateOf(thread({ settled: true, finishedUnseen: true }), NOW)).toBeNull();
  });

  it("ends the rest when the snooze expires", () => {
    expect(characterStateOf(thread({ snoozedUntil: NOW }), NOW)).toBe("idle");
  });

  it("ranks a request to the user over work, and work over a past outcome", () => {
    const everything = {
      pendingApproval: true,
      pendingUserInput: true,
      working: true,
      failedUnseen: true,
      finishedUnseen: true,
    };
    expect(characterStateOf(thread(everything), NOW)).toBe("permission");
    expect(characterStateOf(thread({ ...everything, pendingApproval: false }), NOW)).toBe(
      "question",
    );
    const noRequest = { ...everything, pendingApproval: false, pendingUserInput: false };
    expect(characterStateOf(thread(noRequest), NOW)).toBe("working");
    expect(characterStateOf(thread({ ...noRequest, working: false }), NOW)).toBe("error");
  });

  it("keeps a snoozed thread resting even if its question predates the snooze", () => {
    expect(characterStateOf(thread({ pendingUserInput: true, snoozedUntil: NOW + 1 }), NOW)).toBe(
      "resting",
    );
    expect(characterStateOf(thread({ pendingApproval: true, snoozedUntil: NOW + 1 }), NOW)).toBe(
      "resting",
    );
  });

  it("shows the question again once the snooze expires or was cleared by a raised hand", () => {
    expect(characterStateOf(thread({ pendingUserInput: true, snoozedUntil: NOW }), NOW)).toBe(
      "question",
    );
    expect(characterStateOf(thread({ pendingUserInput: true, snoozedUntil: null }), NOW)).toBe(
      "question",
    );
  });
});
