export const THEME_IDS = ["classic", "futurist", "pirate", "viking", "steampunk"] as const;
export type ThemeId = (typeof THEME_IDS)[number];
export const SEASON_IDS = ["spring", "summer", "autumn", "winter"] as const;
export type SeasonId = (typeof SEASON_IDS)[number];
// Priority order: the first active event with a hat crowns the dwarves. Decor stacks in the
// reverse order, so the first event is drawn last, on top.
export const EVENT_IDS = [
  "birthday",
  "christmas",
  "halloween",
  "easter",
  "stpatrick",
  "newyear",
  "valentine",
  "bastille",
] as const;
export type EventId = (typeof EVENT_IDS)[number];

export type ThemeSetting = ThemeId | "random";
export type BoardThemeSetting = ThemeId | "same";
export type SeasonSetting = SeasonId | "auto" | "off";
export type EventSetting = EventId | "auto" | "off";

export interface LookSettings {
  readonly theme: ThemeSetting;
  readonly boardTheme: BoardThemeSetting;
  readonly season: SeasonSetting;
  readonly event: EventSetting;
  /** `MM-DD`, or null for none. */
  readonly birthday: string | null;
}

export interface Look {
  readonly theme: ThemeId;
  readonly season: SeasonId | null;
  readonly events: readonly EventId[];
}

// Longest month lengths; February counts its leap day.
export const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

/** `MM-DD` with a real month and day (02-29 included), else null. */
export function parseBirthday(value: unknown): string | null {
  const match = typeof value === "string" ? /^(\d\d)-(\d\d)$/.exec(value) : null;
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const longest = DAYS_IN_MONTH[month - 1];
  return longest !== undefined && day >= 1 && day <= longest ? `${match[1]}-${match[2]}` : null;
}

// Local dates only; month * 100 + day keeps the windows readable.
const monthDay = (date: Date) => (date.getMonth() + 1) * 100 + date.getDate();
const between = (from: number, to: number) => (date: Date) =>
  monthDay(date) >= from && monthDay(date) <= to;
const isLeap = (year: number) => new Date(year, 1, 29).getMonth() === 1;

/** Easter Sunday, anonymous Gregorian algorithm (Meeus/Jones/Butcher), at local midnight. */
export function easterOf(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h =
    (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** Northern hemisphere, fixed boundaries. */
export function seasonOf(date: Date): SeasonId {
  const md = monthDay(date);
  if (md >= 320 && md <= 620) return "spring";
  if (md >= 621 && md <= 922) return "summer";
  if (md >= 923 && md <= 1220) return "autumn";
  return "winter";
}

const EVENT_DATES: Record<EventId, (date: Date, birthday: string | null) => boolean> = {
  // A 02-29 birthday is kept on 02-28 in other years.
  birthday: (date, birthday) => {
    if (!birthday) return false;
    const md = Number(birthday.replace("-", ""));
    return monthDay(date) === (md === 229 && !isLeap(date.getFullYear()) ? 228 : md);
  },
  christmas: between(1201, 1226),
  halloween: between(1025, 1031),
  // Holy Saturday to Easter Monday.
  easter: (date) => {
    const sunday = easterOf(date.getFullYear());
    const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const days = Math.round((today.getTime() - sunday.getTime()) / 86_400_000);
    return days >= -1 && days <= 1;
  },
  stpatrick: between(315, 317),
  newyear: (date) => monthDay(date) === 1231 || monthDay(date) === 101,
  valentine: between(214, 214),
  bastille: between(714, 714),
};

export const activeEvents = (date: Date, birthday: string | null = null): EventId[] =>
  EVENT_IDS.filter((id) => EVENT_DATES[id](date, birthday));

/** A stable non-negative number for a string. */
export function hashString(text: string): number {
  let n = 0;
  for (const ch of text) n = (n * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(n);
}

/**
 * On the board its own theme ("same" follows the chat's), else the chat's. "random" is a theme
 * per thread, from its id; with no thread or on the board, classic.
 */
function themeOf(settings: LookSettings, threadId: string | null, board: boolean): ThemeId {
  const id = board && settings.boardTheme !== "same" ? settings.boardTheme : settings.theme;
  if (id !== "random") return id;
  return board || !threadId
    ? "classic"
    : (THEME_IDS[hashString(threadId) % THEME_IDS.length] ?? "classic");
}

/** What to draw on that date: the theme, a season or null, and the events in priority order. */
export function resolveLook(
  settings: LookSettings,
  date: Date,
  { threadId = null, board = false }: { threadId?: string | null; board?: boolean } = {},
): Look {
  return {
    theme: themeOf(settings, threadId, board),
    season:
      settings.season === "off"
        ? null
        : settings.season === "auto"
          ? seasonOf(date)
          : settings.season,
    events:
      settings.event === "off"
        ? []
        : settings.event === "auto"
          ? activeEvents(date, parseBirthday(settings.birthday))
          : [settings.event],
  };
}
