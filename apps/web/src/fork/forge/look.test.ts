import { describe, expect, it } from "vite-plus/test";

import {
  activeEvents,
  easterOf,
  parseBirthday,
  resolveLook,
  seasonOf,
  THEME_IDS,
  type LookSettings,
} from "./look";

const day = (year: number, month: number, date: number) => new Date(year, month - 1, date, 12);
const ymd = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()];

const AUTO: LookSettings = {
  theme: "classic",
  boardTheme: "same",
  season: "auto",
  event: "auto",
  birthday: null,
};

describe("easterOf", () => {
  it.each([
    [2024, [2024, 3, 31]],
    [2025, [2025, 4, 20]],
    [2026, [2026, 4, 5]],
    [2027, [2027, 3, 28]],
  ])("finds Easter Sunday %i", (year, expected) => {
    expect(ymd(easterOf(year))).toEqual(expected);
  });
});

describe("seasonOf", () => {
  it.each([
    [day(2026, 3, 19), "winter"],
    [day(2026, 3, 20), "spring"],
    [day(2026, 6, 20), "spring"],
    [day(2026, 6, 21), "summer"],
    [day(2026, 9, 22), "summer"],
    [day(2026, 9, 23), "autumn"],
    [day(2026, 12, 20), "autumn"],
    [day(2026, 12, 21), "winter"],
  ])("puts %s in %s", (date, season) => {
    expect(seasonOf(date)).toBe(season);
  });
});

describe("activeEvents", () => {
  it.each([
    [day(2026, 12, 1), "christmas"],
    [day(2026, 12, 26), "christmas"],
    [day(2026, 10, 25), "halloween"],
    [day(2026, 10, 31), "halloween"],
    [day(2026, 4, 4), "easter"],
    [day(2026, 4, 6), "easter"],
    [day(2026, 3, 15), "stpatrick"],
    [day(2026, 3, 17), "stpatrick"],
    [day(2026, 12, 31), "newyear"],
    [day(2027, 1, 1), "newyear"],
    [day(2026, 2, 14), "valentine"],
    [day(2026, 7, 14), "bastille"],
  ])("dresses %s for %s", (date, event) => {
    expect(activeEvents(date)).toContain(event);
  });

  it.each([
    day(2026, 11, 30),
    day(2026, 12, 27),
    day(2026, 10, 24),
    day(2026, 11, 1),
    day(2026, 4, 3),
    day(2026, 4, 7),
    day(2026, 3, 14),
    day(2026, 3, 18),
    day(2027, 1, 2),
    day(2026, 2, 13),
    day(2026, 7, 15),
  ])("leaves %s plain", (date) => {
    expect(activeEvents(date)).toEqual([]);
  });

  it("puts the birthday first when it falls on Christmas", () => {
    expect(activeEvents(day(2026, 12, 25), "12-25")).toEqual(["birthday", "christmas"]);
  });

  it("keeps a 29 February birthday on 28 February in other years", () => {
    expect(activeEvents(day(2027, 2, 28), "02-29")).toEqual(["birthday"]);
  });

  it("keeps a 29 February birthday on its own day in leap years", () => {
    expect(activeEvents(day(2028, 2, 28), "02-29")).toEqual([]);
    expect(activeEvents(day(2028, 2, 29), "02-29")).toEqual(["birthday"]);
  });
});

describe("parseBirthday", () => {
  it.each(["03-07", "02-29", "12-31"])("accepts %s", (value) => {
    expect(parseBirthday(value)).toBe(value);
  });

  it.each(["02-30", "13-01", "00-10", "04-31", "3-7", "", null, 307])("rejects %s", (value) => {
    expect(parseBirthday(value)).toBeNull();
  });
});

describe("resolveLook", () => {
  const christmasEve = day(2026, 12, 24);

  it("follows the date when season and event are on auto", () => {
    expect(resolveLook(AUTO, christmasEve)).toEqual({
      theme: "classic",
      season: "winter",
      events: ["christmas"],
    });
  });

  it("shows a forced season and event whatever the date", () => {
    expect(resolveLook({ ...AUTO, season: "summer", event: "halloween" }, christmasEve)).toEqual({
      theme: "classic",
      season: "summer",
      events: ["halloween"],
    });
  });

  it("shows no season and no event when both are off", () => {
    expect(resolveLook({ ...AUTO, season: "off", event: "off" }, christmasEve)).toEqual({
      theme: "classic",
      season: null,
      events: [],
    });
  });

  it("gives a thread the same random theme every time", () => {
    const random = { ...AUTO, theme: "random" } as const;
    const first = resolveLook(random, christmasEve, { threadId: "thread-42" }).theme;
    expect(THEME_IDS).toContain(first);
    expect(resolveLook(random, day(2027, 5, 1), { threadId: "thread-42" }).theme).toBe(first);
  });

  it("draws a random theme in classic with no thread yet", () => {
    expect(resolveLook({ ...AUTO, theme: "random" }, christmasEve).theme).toBe("classic");
  });

  it("uses the board theme on the board", () => {
    const settings = { ...AUTO, theme: "pirate", boardTheme: "viking" } as const;
    expect(resolveLook(settings, christmasEve, { board: true }).theme).toBe("viking");
    expect(resolveLook(settings, christmasEve, { threadId: "t" }).theme).toBe("pirate");
  });

  it("follows the chat theme on the board when set to same", () => {
    const settings = { ...AUTO, theme: "steampunk" } as const;
    expect(resolveLook(settings, christmasEve, { board: true }).theme).toBe("steampunk");
  });

  it("draws the board in classic when it follows a random chat theme", () => {
    const settings = { ...AUTO, theme: "random" } as const;
    expect(resolveLook(settings, christmasEve, { threadId: "t", board: true }).theme).toBe(
      "classic",
    );
  });
});
