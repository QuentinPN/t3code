import type { UsageSummaryInput } from "@t3tools/contracts";
import { usageLoadingState } from "@t3tools/client-runtime/state/usage-progress";
import { enumerateDays, enumerateHourStarts, makeWindow } from "@t3tools/shared/usageFormat";
import type { MergedUsage } from "@t3tools/shared/usageMerge";

import type { HomeWidgetRange } from "./config";

/** How long the requested window stays as it is; a new one fetches again. */
const USAGE_WINDOW_MS = 5 * 60_000;
const COST_MODEL_LIMIT = 4;

const RANGE_DAYS: Record<HomeWidgetRange, number> = { "24h": 1, "7d": 7, "30d": 30, "90d": 90 };

export interface UsageWindow {
  readonly range: HomeWidgetRange;
  readonly input: UsageSummaryInput;
  readonly expiresAt: number;
}

/** The one request a range needs, as the Usage page makes it: by hour for 24h, by day otherwise. */
export function makeUsageWindow(range: HomeWidgetRange, now: Date): UsageWindow {
  return {
    range,
    input: makeWindow(RANGE_DAYS[range], now, range === "24h" ? "hour" : "day"),
    expiresAt: now.getTime() + USAGE_WINDOW_MS,
  };
}

/** The first day of a day range ending on `untilDay`. */
export function rangeFirstDay(range: HomeWidgetRange, untilDay: string): string {
  const [year = 0, month = 1, day = 1] = untilDay.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - (RANGE_DAYS[range] - 1)))
    .toISOString()
    .slice(0, 10);
}

export type UsagePoint =
  | { readonly kind: "hour"; readonly hoursAgo: number; readonly tokens: number }
  | { readonly kind: "day"; readonly day: string; readonly tokens: number };

/**
 * Tokens processed per hour (24h) or per day, oldest first, with a point for every empty slot.
 * `window` is the one `merged` answered.
 */
export function usageSeries(
  range: HomeWidgetRange,
  merged: Pick<MergedUsage, "daily" | "hourly">,
  window: UsageSummaryInput,
): readonly UsagePoint[] {
  if (range === "24h") {
    const byHour = new Map(merged.hourly.map((entry) => [entry.hourStart, entry.totalTokens]));
    const starts = enumerateHourStarts(window.sinceTime ?? "", window.untilTime ?? "");
    return starts.map((start, index) => ({
      kind: "hour",
      hoursAgo: starts.length - 1 - index,
      tokens: byHour.get(start) ?? 0,
    }));
  }
  const byDay = new Map(merged.daily.map((entry) => [entry.day, entry.totalTokens]));
  return enumerateDays(rangeFirstDay(range, window.untilDay), window.untilDay).map((day) => ({
    kind: "day",
    day,
    tokens: byDay.get(day) ?? 0,
  }));
}

export interface CostFigures {
  readonly costUsd: number;
  readonly savingsUsd: number;
  readonly tokens: number;
  /** The server's distinct count; only a window it answered has one, so null for 7d and 30d. */
  readonly sessions: number | null;
  readonly models: ReadonlyArray<{
    readonly provider: string;
    readonly model: string;
    readonly costUsd: number;
    readonly share: number;
  }>;
}

export function costFigures(range: HomeWidgetRange, merged: MergedUsage): CostFigures {
  return {
    costUsd: merged.costUsd,
    savingsUsd: merged.costQuality.cacheSavingsUsd,
    tokens: merged.totalTokens,
    sessions: range === "24h" || range === "90d" ? merged.sessions : null,
    models: merged.models.slice(0, COST_MODEL_LIMIT).map((entry) => ({
      provider: entry.provider,
      model: entry.model,
      costUsd: entry.costUsd,
      share: entry.costShare,
    })),
  };
}

/**
 * The server first answers from its last scan, with the sources it is still reading marked
 * refreshing. Zero totals from such an answer are not "no usage" yet.
 */
export function isUsageStillReading(
  environments: Parameters<typeof usageLoadingState>[0],
  merged: Pick<MergedUsage, "costUsd" | "totalTokens">,
): boolean {
  return (
    merged.totalTokens === 0 && merged.costUsd === 0 && usageLoadingState(environments).partial
  );
}
