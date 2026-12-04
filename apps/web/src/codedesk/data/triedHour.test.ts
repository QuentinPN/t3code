import { describe, expect, it } from "vite-plus/test";

import { clockReading } from "./triedHour.ts";

describe("clockReading", () => {
  const afternoon = new Date(2026, 11, 4, 14, 32, 45).getTime();

  it("reads the hour and minute the hands show, as the locale writes them", () => {
    expect(clockReading(afternoon, null, "fr")).toBe("14:32");
    expect(clockReading(afternoon, null, "en-US")).toMatch(/^2:32\sPM$/);
  });

  it("reads the tried hour the hands show, not the real one", () => {
    expect(clockReading(afternoon, "night", "fr")).toBe("23:00");
  });
});
