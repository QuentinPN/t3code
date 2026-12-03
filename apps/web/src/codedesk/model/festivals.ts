// Derived from OpenSpace shared/festivals.ts (MIT, see ../NOTICE): the days the office dresses up
// for, and who a day is for. Pure: the date is given.
import type { CrewMember } from "@t3tools/contracts";

export const FESTIVALS = [
  "newYear",
  "epiphany",
  "chineseNewYear",
  "candlemas",
  "valentine",
  "songkran",
  "easter",
  "mayDay",
  "music",
  "bastille",
  "summer",
  "birthday",
  "halloween",
  "christmas",
] as const;
export type Festival = (typeof FESTIVALS)[number];

const FESTIVAL_IDS: ReadonlySet<string> = new Set(FESTIVALS);
export const isFestival = (value: string): value is Festival => FESTIVAL_IDS.has(value);

/** The first day of the lunar new year by year, as [month, day]: it follows no simple rule. */
const LUNAR_NEW_YEAR: Readonly<Record<number, readonly [number, number]>> = {
  2026: [2, 17],
  2027: [2, 6],
  2028: [1, 26],
  2029: [2, 13],
  2030: [2, 3],
  2031: [1, 23],
  2032: [2, 11],
  2033: [1, 31],
  2034: [2, 19],
  2035: [2, 8],
  2036: [1, 28],
  2037: [2, 15],
  2038: [2, 4],
  2039: [1, 24],
  2040: [2, 12],
};

/** Easter Sunday of a year (the anonymous Gregorian algorithm), as [month, day]. */
export function easterSunday(year: number): readonly [number, number] {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const days = h + l - 7 * m + 114;
  return [Math.floor(days / 31), (days % 31) + 1];
}

const DAY_MS = 86_400_000;

/** Days from [month, day] of the date's year to the date, negative before it. */
const daysFrom = (date: Date, [month, day]: readonly [number, number]) =>
  Math.round(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
      Date.UTC(date.getFullYear(), month - 1, day)) /
      DAY_MS,
  );

const monthDay = (date: Date) =>
  `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** Whether a member's "MM-DD" birthday falls on `date`; February 29 is kept on the 28th in common years. */
export function birthdayToday(member: Pick<CrewMember, "birthday">, date: Date): boolean {
  const { birthday } = member;
  if (birthday === undefined) return false;
  if (birthday === "02-29" && !isLeapYear(date.getFullYear())) {
    return date.getMonth() === 1 && date.getDate() === 28;
  }
  return birthday === monthDay(date);
}

/**
 * The festival of a day, or null. One a day: a crew member's birthday wins, then the one-day
 * festivals over the longer ones they fall in (Valentine's Day over the lunar new year).
 */
export function festivalOn(
  date: Date,
  crew: ReadonlyArray<Pick<CrewMember, "birthday">> = [],
): Festival | null {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const on = (m: number, d: number) => month === m && day === d;
  const within = (from: number, to: number, origin: readonly [number, number]) => {
    const days = daysFrom(date, origin);
    return days >= from && days <= to;
  };
  if (crew.some((member) => birthdayToday(member, date))) return "birthday";
  if (on(1, 6)) return "epiphany";
  if (on(2, 2)) return "candlemas";
  if (on(2, 14)) return "valentine";
  if (on(5, 1)) return "mayDay";
  if (on(6, 21)) return "music";
  if ((month === 12 && day === 31) || (month === 1 && day <= 2)) return "newYear";
  const lunar = LUNAR_NEW_YEAR[date.getFullYear()];
  if (lunar && within(-1, 3, lunar)) return "chineseNewYear";
  if (month === 4 && day >= 13 && day <= 15) return "songkran";
  if (within(-1, 1, easterSunday(date.getFullYear()))) return "easter";
  if (month === 7 && (day === 13 || day === 14)) return "bastille";
  if ((month === 7 && day >= 15) || month === 8) return "summer";
  if (month === 10 || (month === 11 && day <= 2)) return "halloween";
  if (month === 12 && day <= 26) return "christmas";
  return null;
}

/**
 * A day's festival and who it is for: the members whose birthday it is (the user, when a birthday
 * is only tried), or at Epiphany the user and one of the crew drawn for the year, crowned.
 */
export interface FestiveDay {
  readonly festival: Festival | null;
  readonly guests: ReadonlySet<string>;
  readonly selfGuest: boolean;
}

const NO_FESTIVAL: FestiveDay = { festival: null, guests: new Set(), selfGuest: false };

/** `tried`: the festival previewed, shown even with the festivals off. */
export function festiveDay(
  date: Date,
  crew: readonly CrewMember[],
  { enabled, tried }: { readonly enabled: boolean; readonly tried: Festival | null },
): FestiveDay {
  const festival = tried ?? (enabled ? festivalOn(date, crew) : null);
  if (festival === null) return NO_FESTIVAL;
  const self = crew.find((member) => member.self);
  let guests: readonly CrewMember[] = [];
  if (festival === "birthday") {
    const born = crew.filter((member) => birthdayToday(member, date));
    guests = born.length > 0 ? born : self ? [self] : [];
  } else if (festival === "epiphany") {
    const others = crew.filter((member) => !member.self);
    const drawn = others[(date.getFullYear() * 7919) % Math.max(1, others.length)];
    guests = [self, drawn].filter((member) => member !== undefined);
  }
  return {
    festival,
    guests: new Set(guests.map((member) => member.id)),
    selfGuest: self !== undefined && guests.includes(self),
  };
}
