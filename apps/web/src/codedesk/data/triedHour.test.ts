import { describe, expect, it } from "vite-plus/test";

import { clockReading } from "./triedHour.ts";

describe("clockReading", () => {
  const afternoon = new Date(2026, 11, 4, 14, 32, 45).getTime();

  it("reads the hour and minute the hands show on a 24-hour dial, whatever the locale", () => {
    expect(clockReading(afternoon, null, "fr")).toBe("14:32");
    expect(clockReading(afternoon, null, "en-US")).toBe("14:32");
  });

  it("reads the tried hour the hands show, not the real one", () => {
    expect(clockReading(afternoon, "night", "fr")).toBe("23:00");
  });
});
