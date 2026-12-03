import { describe, expect, it } from "vite-plus/test";

import type { HomeThread } from "../homeWidgets/model";
import { assignSlots, boardAgents, MAX_DWARVES, threadAgents } from "./agents";

const thread = (
  key: string,
  status: HomeThread["status"],
  parentKey: string | null = null,
): HomeThread => ({ key, title: key, status, parentKey, projectKey: "env/project" }) as HomeThread;

describe("threadAgents", () => {
  it("puts the open thread first, then its subagents with something going on", () => {
    const threads = [
      thread("sub-1", "working", "open"),
      thread("open", "needs-you"),
      thread("sub-2", "waiting", "open"),
      thread("sub-3", "ready", "open"),
      thread("other", "working"),
      thread("other-sub", "working", "other"),
    ];
    expect(threadAgents(threads, "open").map(({ key, state }) => [key, state])).toEqual([
      ["open", "ask"],
      ["sub-1", "work"],
      ["sub-2", "work"],
    ]);
  });

  it("finds no agent without an open thread", () => {
    expect(threadAgents([thread("a", "working")], null)).toEqual([]);
  });

  it("leaves out failed and ready threads", () => {
    expect(threadAgents([thread("open", "failed")], "open")).toEqual([]);
    expect(threadAgents([thread("open", "ready")], "open")).toEqual([]);
  });
});

describe("boardAgents", () => {
  it("lists every thread with something going on before the subagents", () => {
    const threads = [
      thread("a-sub", "working", "a"),
      thread("a", "working"),
      thread("b", "ready"),
      thread("c", "needs-you"),
    ];
    expect(boardAgents(threads).map(({ key }) => key)).toEqual(["a", "c", "a-sub"]);
  });
});

describe("assignSlots", () => {
  const self = (key: string) => key;

  it("keeps each item on the slot it had", () => {
    const { slots } = assignSlots(new Map([["b", 3]]), ["a", "b"], MAX_DWARVES, self);
    expect(slots.get("b")).toBe(3);
  });

  it("gives newcomers the lowest free slot", () => {
    const { slots } = assignSlots(new Map([["b", 0]]), ["a", "b", "c"], MAX_DWARVES, self);
    expect([slots.get("a"), slots.get("c")]).toEqual([1, 2]);
  });

  it("shows at most the cap and counts the rest", () => {
    const items = ["a", "b", "c", "d", "e", "f", "g", "h"];
    const { shown, extra } = assignSlots(new Map(), items, MAX_DWARVES, self);
    expect(shown.map(({ item }) => item)).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(extra).toBe(2);
  });
});
