import { useState } from "react";

import { useDeadlinePassed } from "../../hooks/useDeadline";
import { useUsage } from "../../state/usage";
import type { HomeWidgetRange } from "./config";
import {
  costFigures,
  isUsageStillReading,
  makeUsageWindow,
  usageSeries,
  type CostFigures,
  type UsagePoint,
  type UsageWindow,
} from "./usageFigures";

export type HomeUsage =
  | { readonly state: "loading" | "unavailable" }
  | {
      readonly state: "ready";
      readonly series: readonly UsagePoint[];
      readonly figures: CostFigures;
    };

// Shared by every mount, so reopening Home within the period reuses what was fetched.
let currentWindow: UsageWindow | null = null;

function readUsageWindow(range: HomeWidgetRange): UsageWindow {
  const now = Date.now();
  if (currentWindow === null || currentWindow.range !== range || now >= currentWindow.expiresAt) {
    currentWindow = makeUsageWindow(range, new Date(now));
  }
  return currentWindow;
}

/**
 * The Usage page's data for the dashboard: only the window the range needs, by hour for 24h and
 * by day otherwise, asked again at most every few minutes. Only mounted while a usage card shows.
 */
export function useHomeUsage(range: HomeWidgetRange): HomeUsage {
  const [window, setWindow] = useState(() => readUsageWindow(range));
  const expired = useDeadlinePassed(window.expiresAt);
  if (expired || window.range !== range) setWindow(readUsageWindow(range));
  const { shown, isPending } = useUsage(window.input);

  if (!shown?.environments.some((environment) => environment.summary !== null)) {
    return { state: isPending ? "loading" : "unavailable" };
  }
  if (isUsageStillReading(shown.environments, shown.merged)) return { state: "loading" };
  return {
    state: "ready",
    series: usageSeries(range, shown.merged, shown.window),
    figures: costFigures(range, shown.merged),
  };
}
