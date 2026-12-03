import { makeWindow } from "@t3tools/shared/usageFormat";
import type { MergedUsage } from "@t3tools/shared/usageMerge";
import { describe, expect, it } from "vite-plus/test";

import type { UsageSummary } from "@t3tools/contracts";

import { isUsageStillReading, rangeFirstDay, usageSeries } from "./usageFigures";

const NOW = new Date("2026-12-03T15:30:20Z");

function usage(parts: Partial<Pick<MergedUsage, "daily" | "hourly">>) {
  return { daily: [], hourly: [], ...parts };
}

describe("rangeFirstDay", () => {
  it("counts the day it ends on, across a month and a year", () => {
    expect(rangeFirstDay("7d", "2026-12-03")).toBe("2026-11-27");
    expect(rangeFirstDay("30d", "2026-01-10")).toBe("2025-12-12");
    expect(rangeFirstDay("90d", "2026-03-01")).toBe("2025-12-02");
  });
});

describe("usageSeries", () => {
  it("gives a point for every hour of the window, empty ones included, current hour last", () => {
    const window = makeWindow(1, NOW, "hour");
    const busyHour = new Date(Date.parse(window.untilTime!) - 4 * 3_600_000).toISOString();
    const series = usageSeries(
      "24h",
      usage({
        hourly: [
          {
            day: "2026-12-03",
            hourStart: busyHour,
            costUsd: 1,
            totalTokens: 500,
            byProvider: new Map(),
          },
        ],
      }),
      window,
    );
    expect(series).toHaveLength(24);
    expect(series.at(-1)).toMatchObject({ kind: "hour", hoursAgo: 0, tokens: 0 });
    expect(series.find((point) => point.tokens === 500)).toMatchObject({ hoursAgo: 3 });
  });

  it("cuts 7d out of the 90-day buckets and fills the days with no usage", () => {
    const window = makeWindow(90, NOW, "day");
    const series = usageSeries(
      "7d",
      usage({
        daily: [
          { day: "2026-12-03", costUsd: 1, totalTokens: 40, byProvider: new Map() },
          { day: "2026-11-27", costUsd: 1, totalTokens: 7, byProvider: new Map() },
          { day: "2026-11-26", costUsd: 1, totalTokens: 999, byProvider: new Map() },
        ],
      }),
      window,
    );
    expect(series.map((point) => point.tokens)).toEqual([7, 0, 0, 0, 0, 0, 40]);
  });
});

describe("isUsageStillReading", () => {
  const environment = (isPending: boolean, refreshing: boolean) => ({
    label: "Local",
    isConnected: true,
    isPending,
    error: null,
    summary: {
      sources: [{ fingerprint: { provider: "claudeAgent" }, refreshing }],
    } as unknown as UsageSummary,
  });
  const nothing = { costUsd: 0, totalTokens: 0 };

  it("does not take the empty saved answer for no usage while sources are still read", () => {
    expect(isUsageStillReading([environment(true, true)], nothing)).toBe(true);
  });

  it("reports no usage once every source has been read", () => {
    expect(isUsageStillReading([environment(false, false)], nothing)).toBe(false);
  });

  it("shows partial usage that is already there while the rest is read", () => {
    expect(isUsageStillReading([environment(true, true)], { costUsd: 4, totalTokens: 90 })).toBe(
      false,
    );
  });
});
