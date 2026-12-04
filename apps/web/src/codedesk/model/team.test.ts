import { DEFAULT_CODEDESK_PROFILE, DEFAULT_LOOK, type CodeDeskProfile } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { exportTeam, importTeam } from "./team.ts";

const ADA = { id: "ada", name: "Ada", look: { ...DEFAULT_LOOK, hair: "afro" as const } };
const ME = { id: "me", name: "Me", look: DEFAULT_LOOK, self: true as const };
const profileWith = (crew: CodeDeskProfile["crew"]): CodeDeskProfile => ({
  ...DEFAULT_CODEDESK_PROFILE,
  crew,
  assignments: { "e:t1": "ada" },
});

const imported = (json: string, into: CodeDeskProfile) => {
  const result = importTeam(json, into);
  if (!result.ok) throw new Error(result.error);
  return result.profile;
};

describe("exportTeam and importTeam", () => {
  it("bring the team over to an empty profile", () => {
    const team = exportTeam(profileWith([ME, ADA]));

    expect(imported(team, DEFAULT_CODEDESK_PROFILE).crew).toEqual([ME, ADA]);
  });

  it("leave the assignments out of the file", () => {
    expect(exportTeam(profileWith([ADA]))).not.toContain("e:t1");
  });

  it("give an imported member a new id when its id is taken, keeping the assignments", () => {
    const current = profileWith([ADA]);

    const profile = imported(exportTeam(profileWith([{ ...ADA, name: "Other Ada" }])), current);

    expect(profile.assignments).toEqual({ "e:t1": "ada" });
    expect(profile.crew[0]).toEqual(ADA);
    expect(profile.crew[1]?.name).toBe("Other Ada");
    expect(profile.crew[1]?.id).not.toBe("ada");
  });

  it("keep a single user when both teams have one", () => {
    const profile = imported(exportTeam(profileWith([{ ...ME, id: "me2" }])), profileWith([ME]));

    expect(profile.crew.filter((member) => member.self)).toEqual([ME]);
    expect(profile.crew).toHaveLength(2);
  });

  it.each(["not json", "{}", JSON.stringify({ format: "codedesk-team", version: 2, crew: [] })])(
    "refuse %s",
    (json) => {
      expect(importTeam(json, DEFAULT_CODEDESK_PROFILE)).toEqual({
        ok: false,
        error: "not-a-team",
      });
    },
  );
});

describe("importTeam from an OpenSpace crew", () => {
  const openSpaceCrew = JSON.stringify({
    members: [
      { name: "Me", look: { ...DEFAULT_LOOK, hair: "bob" }, self: true, birthday: "03-14" },
      { name: "Zoe", look: { ...DEFAULT_LOOK, top: "luffyVest" }, jobs: ["code"] },
      { name: "Old", look: null },
      { name: "Ada", look: DEFAULT_LOOK },
    ],
  });

  it("bring its members over with their looks, birthdays and the user", () => {
    const crew = imported(openSpaceCrew, DEFAULT_CODEDESK_PROFILE).crew;

    expect(crew.map(({ id: _id, ...member }) => member)).toEqual([
      { name: "Me", look: { ...DEFAULT_LOOK, hair: "bob" }, self: true, birthday: "03-14" },
      { name: "Zoe", look: { ...DEFAULT_LOOK, top: "luffyVest" } },
      { name: "Old", look: DEFAULT_LOOK },
      { name: "Ada", look: DEFAULT_LOOK },
    ]);
    expect(new Set(crew.map(({ id }) => id)).size).toBe(4);
  });

  it("skip the members whose name is already in the team", () => {
    const crew = imported(openSpaceCrew, profileWith([ADA])).crew;

    expect(crew.map(({ name }) => name)).toEqual(["Ada", "Me", "Zoe", "Old"]);
    expect(crew[0]).toEqual(ADA);
  });

  it("skip blank names and a name repeated in the file", () => {
    const json = JSON.stringify({
      members: [{ name: "Zoe" }, { name: " Zoe " }, { name: "  " }, { name: "Max" }],
    });

    expect(imported(json, DEFAULT_CODEDESK_PROFILE).crew.map(({ name }) => name)).toEqual([
      "Zoe",
      "Max",
    ]);
  });

  it("read a team file as one even when it also has members", () => {
    const json = JSON.stringify({ ...JSON.parse(exportTeam(profileWith([ADA]))), members: [] });

    expect(imported(json, DEFAULT_CODEDESK_PROFILE).crew).toEqual([ADA]);
  });
});
