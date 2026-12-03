import * as Schema from "effect/Schema";
import { msg } from "gt-react";

import { setForkExtensionConfig, useForkExtensionConfig } from "../extensions";

export const HOME_WIDGET_IDS = ["now", "needs", "active", "recent", "activity", "cost"] as const;
export type HomeWidgetId = (typeof HOME_WIDGET_IDS)[number];

export const HOME_WIDGET_TITLES: Record<HomeWidgetId, string> = {
  now: msg("Now"),
  needs: msg("Needs you"),
  active: msg("Active agents"),
  recent: msg("Recent"),
  activity: msg("Activity"),
  cost: msg("Cost"),
};

export const HOME_WIDGET_RANGES = ["24h", "7d", "30d", "90d"] as const;
export type HomeWidgetRange = (typeof HOME_WIDGET_RANGES)[number];

const HomeWidgetsConfig = Schema.Struct({
  order: Schema.optionalKey(Schema.Array(Schema.String)),
  off: Schema.optionalKey(Schema.Array(Schema.String)),
  collapsed: Schema.optionalKey(Schema.Boolean),
  range: Schema.optionalKey(Schema.Literals(HOME_WIDGET_RANGES)),
});
type HomeWidgetsConfig = typeof HomeWidgetsConfig.Type;

const NO_CONFIG: HomeWidgetsConfig = {};

export interface HomeWidgetsSettings {
  readonly order: readonly HomeWidgetId[];
  readonly off: readonly HomeWidgetId[];
  readonly collapsed: boolean;
  readonly range: HomeWidgetRange;
}

const isWidgetId = (id: string): id is HomeWidgetId =>
  (HOME_WIDGET_IDS as readonly string[]).includes(id);

/** Stored options to the full layout: unknown ids dropped, widgets added since appended in default order. */
export function resolveHomeWidgetsSettings(stored: HomeWidgetsConfig): HomeWidgetsSettings {
  const order = [...new Set((stored.order ?? []).filter(isWidgetId))];
  return {
    order: [...order, ...HOME_WIDGET_IDS.filter((id) => !order.includes(id))],
    off: (stored.off ?? []).filter(isWidgetId),
    collapsed: stored.collapsed === true,
    range: stored.range ?? HOME_WIDGET_RANGES[0],
  };
}

/** `order` with `id` moved by `by` places, stopping at either end. */
export function moveHomeWidget(
  order: readonly HomeWidgetId[],
  id: HomeWidgetId,
  by: number,
): readonly HomeWidgetId[] {
  const from = order.indexOf(id);
  const to = Math.min(order.length - 1, Math.max(0, from + by));
  if (from < 0 || from === to) return order;
  const next = [...order];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function useHomeWidgetsSettings(): HomeWidgetsSettings {
  return resolveHomeWidgetsSettings(
    useForkExtensionConfig("home-widgets", HomeWidgetsConfig, NO_CONFIG),
  );
}

/** Writes only what changed; the rest of the layout is stored as it stands. */
export function saveHomeWidgetsSettings(
  current: HomeWidgetsSettings,
  patch: Partial<HomeWidgetsSettings>,
) {
  setForkExtensionConfig("home-widgets", { ...current, ...patch });
}

export const HOME_WIDGET_RANGE_LABELS: Record<HomeWidgetRange, string> = {
  "24h": msg("24h"),
  "7d": msg("7d"),
  "30d": msg("30d"),
  "90d": msg("90d"),
};
