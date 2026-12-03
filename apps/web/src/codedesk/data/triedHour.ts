import { sessionValue } from "./sessionValue";

export const TRIED_HOURS = { morning: 7, noon: 12, evening: 19, night: 23 } as const;
export type TriedHour = keyof typeof TRIED_HOURS;

export const isTriedHour = (value: unknown): value is TriedHour =>
  typeof value === "string" && Object.hasOwn(TRIED_HOURS, value);

export const { use: useTriedHour, set: tryHour } = sessionValue<TriedHour>();

/** The time the scene shows at `now`: the tried hour of that day, or `now` itself. */
export function shownTime(now: number, hour: TriedHour | null): number {
  if (hour === null) return now;
  const shown = new Date(now);
  shown.setHours(TRIED_HOURS[hour], 0, 0, 0);
  return shown.getTime();
}
