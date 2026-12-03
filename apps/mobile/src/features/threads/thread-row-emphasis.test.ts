import { describe, expect, it } from "vite-plus/test";

import { shouldRecedeThreadRow } from "./thread-row-emphasis";

describe("shouldRecedeThreadRow", () => {
  const base = { idle: true, status: "ready", selected: false, fresh: false } as const;

  it("fades a quiet idle row", () => {
    expect(shouldRecedeThreadRow(base)).toBe(true);
  });

  it("keeps working, waiting, and outside-Idle rows at full strength", () => {
    expect(shouldRecedeThreadRow({ ...base, idle: false, status: "working" })).toBe(false);
    expect(shouldRecedeThreadRow({ ...base, idle: false, status: "waiting" })).toBe(false);
    expect(shouldRecedeThreadRow({ ...base, idle: false })).toBe(false);
  });

  it("keeps idle rows that want the user at full strength", () => {
    expect(shouldRecedeThreadRow({ ...base, fresh: true })).toBe(false);
    expect(shouldRecedeThreadRow({ ...base, selected: true })).toBe(false);
    expect(shouldRecedeThreadRow({ ...base, status: "approval" })).toBe(false);
    expect(shouldRecedeThreadRow({ ...base, status: "failed" })).toBe(false);
  });
});
