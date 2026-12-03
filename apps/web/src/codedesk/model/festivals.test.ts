import { DEFAULT_LOOK, type CrewMember } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { birthdayToday, easterSunday, festivalOn, festiveDay } from "./festivals.ts";

const day = (year: number, month: number, date: number) => new Date(year, month - 1, date, 12);
const member = (id: string, extra: Partial<CrewMember> = {}): CrewMember => ({
  id,
  name: id,
  look: DEFAULT_LOOK,
  ...extra,
});

describe("easterSunday", () => {
  it.each([
    [2024, [3, 31]],
    [2025, [4, 20]],
    [2026, [4, 5]],
    [2027, [3, 28]],
    [2038, [4, 25]],
  ] as const)("falls in %i on the published date", (year, expected) => {
    expect(easterSunday(year)).toEqual(expected);
  });
});

describe("festivalOn", () => {
  it.each([
    [day(2026, 12, 31), "newYear"],
    [day(2027, 1, 2), "newYear"],
    [day(2027, 1, 3), null],
    [day(2027, 1, 6), "epiphany"],
    [day(2026, 2, 16), "chineseNewYear"],
    [day(2026, 2, 20), "chineseNewYear"],
    [day(2026, 2, 21), null],
    [day(2028, 1, 25), "chineseNewYear"],
    [day(2026, 2, 14), "valentine"],
    [day(2026, 4, 4), "easter"],
    [day(2026, 4, 6), "easter"],
    [day(2026, 4, 7), null],
    [day(2027, 3, 29), "easter"],
    [day(2026, 4, 13), "songkran"],
    [day(2026, 7, 14), "bastille"],
    [day(2026, 7, 15), "summer"],
    [day(2026, 8, 31), "summer"],
    [day(2026, 9, 1), null],
    [day(2026, 10, 1), "halloween"],
    [day(2026, 11, 2), "halloween"],
    [day(2026, 11, 3), null],
    [day(2026, 12, 26), "christmas"],
    [day(2026, 12, 27), null],
  ] as const)("dresses %s for %s", (date, expected) => {
    expect(festivalOn(date)).toBe(expected);
  });

  it("puts a crew member's birthday before the festival of the day", () => {
    expect(festivalOn(day(2026, 12, 24), [member("ada", { birthday: "12-24" })])).toBe("birthday");
  });
});

describe("birthdayToday", () => {
  it("celebrates a February 29 birthday on the 28th in a common year only", () => {
    const leapling = { birthday: "02-29" };
    expect(birthdayToday(leapling, day(2027, 2, 28))).toBe(true);
    expect(birthdayToday(leapling, day(2028, 2, 28))).toBe(false);
    expect(birthdayToday(leapling, day(2028, 2, 29))).toBe(true);
  });
});

describe("festiveDay", () => {
  const crew = [member("me", { self: true }), member("ada", { birthday: "03-14" })];

  it("is for whoever was born that day, not for the user", () => {
    const today = festiveDay(day(2027, 3, 14), crew, { enabled: true, tried: null });
    expect(today).toMatchObject({ festival: "birthday", selfGuest: false });
    expect([...today.guests]).toEqual(["ada"]);
  });

  it("makes a tried birthday the user's", () => {
    const tried = festiveDay(day(2027, 6, 1), crew, { enabled: true, tried: "birthday" });
    expect(tried.selfGuest).toBe(true);
    expect([...tried.guests]).toEqual(["me"]);
  });

  it("shows a tried festival even with the festivals off, and none of the calendar's", () => {
    const christmas = day(2026, 12, 24);
    expect(festiveDay(christmas, crew, { enabled: false, tried: null }).festival).toBeNull();
    expect(festiveDay(christmas, crew, { enabled: false, tried: "summer" }).festival).toBe(
      "summer",
    );
  });
});
