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

/** What the clocks' hands say at `now`, the tried hour if any, on a 24-hour dial. */
export const clockReading = (now: number, hour: TriedHour | null, locale: string) =>
  new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    shownTime(now, hour),
  );
