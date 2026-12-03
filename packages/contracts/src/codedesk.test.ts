import { describe, expect, it } from "vite-plus/test";
import * as Schema from "effect/Schema";

import { DEFAULT_LOOK, decodeStoredCodeDeskProfile, type CodeDeskProfile } from "./codedesk.ts";
import { ClientSettingsSchema } from "./settings.ts";

const decodeClientSettings = Schema.decodeUnknownSync(ClientSettingsSchema);
const encodeClientSettingsJson = Schema.encodeSync(Schema.fromJsonString(ClientSettingsSchema));
const decodeClientSettingsJson = Schema.decodeUnknownSync(
  Schema.fromJsonString(ClientSettingsSchema),
);

const EMPTY_PROFILE = {
  version: 1,
  crew: [],
  assignments: {},
  ambiance: { mode: "random", same: "office", perProject: {} },
  pinnedProjects: [],
  pet: { species: "cat", variant: "plain" },
  home: "studio",
  hideNames: false,
  officeLife: true,
  festivals: true,
};
const ADA = { id: "m1", name: "Ada", look: { ...DEFAULT_LOOK, hair: "afro", topColor: "#c94f4f" } };

const migrateCodeDeskProfile = (input: unknown): CodeDeskProfile => {
  const stored = decodeStoredCodeDeskProfile(input);
  if ("unreadable" in stored) throw new Error("unreadable profile");
  return stored;
};

describe("decodeStoredCodeDeskProfile", () => {
  it("reads a profile saved before the team as one with no team", () => {
    expect(migrateCodeDeskProfile({ version: 1 })).toEqual(EMPTY_PROFILE);
  });

  it("keeps a valid team and its assignments", () => {
    const profile = {
      version: 1,
      crew: [
        { ...ADA, birthday: "03-14" },
        { id: "me", name: "Me", look: DEFAULT_LOOK, self: true },
      ],
      assignments: { "env:thread": "m1" },
      ambiance: { mode: "same", same: "office", perProject: {} },
      pinnedProjects: [],
      pet: { species: "dog", variant: "corgi", name: "Biscuit", colors: { fur: "#e0903f" } },
      home: "chalet",
      hideNames: true,
      officeLife: false,
      festivals: false,
    };

    expect(migrateCodeDeskProfile(profile)).toEqual(profile);
  });

  it("falls back per trait when a look holds values from a later version", () => {
    const profile = migrateCodeDeskProfile({
      version: 1,
      crew: [{ ...ADA, look: { ...ADA.look, hat: "jetHelmet", skin: "blue", newTrait: 1 } }],
    });

    expect(profile.crew[0]?.look).toEqual({ ...ADA.look, hat: "none", skin: DEFAULT_LOOK.skin });
  });

  it("gives a member saved without a look the default one", () => {
    const { look: _look, ...withoutLook } = ADA;

    expect(migrateCodeDeskProfile({ version: 1, crew: [withoutLook] }).crew[0]?.look).toEqual(
      DEFAULT_LOOK,
    );
  });

  it("drops an unreadable member and keeps the others", () => {
    const profile = migrateCodeDeskProfile({
      version: 1,
      crew: [{ name: "No id", look: DEFAULT_LOOK }, "junk", ADA],
      assignments: { "env:thread": "m1" },
    });

    expect(profile.crew).toEqual([ADA]);
    expect(profile.assignments).toEqual({ "env:thread": "m1" });
  });

  it("drops a malformed birthday and keeps the member", () => {
    const profile = migrateCodeDeskProfile({ version: 1, crew: [{ ...ADA, birthday: "March" }] });

    expect(profile.crew).toEqual([ADA]);
  });

  it("keeps the first of members sharing an id and the first self", () => {
    const profile = migrateCodeDeskProfile({
      version: 1,
      crew: [
        { ...ADA, self: true },
        { ...ADA, name: "Copy" },
        { id: "m2", name: "Bob", look: DEFAULT_LOOK, self: true },
      ],
    });

    expect(profile.crew).toEqual([
      { ...ADA, self: true },
      { id: "m2", name: "Bob", look: DEFAULT_LOOK },
    ]);
  });

  it("drops only the malformed assignments", () => {
    const profile = migrateCodeDeskProfile({
      version: 1,
      crew: [ADA],
      assignments: { "env:t1": "m1", "env:t2": 7, "env:t3": null },
    });

    expect(profile.assignments).toEqual({ "env:t1": "m1" });
  });

  it("keeps the team when the assignments are not a record", () => {
    const profile = migrateCodeDeskProfile({ version: 1, crew: [ADA], assignments: ["m1"] });

    expect(profile).toEqual({ ...EMPTY_PROFILE, crew: [ADA] });
  });

  it("falls back per field of the ambiance choice and keeps the readable ones", () => {
    const profile = migrateCodeDeskProfile({
      version: 1,
      ambiance: { mode: "everywhere", same: "tokyo", perProject: { "env:a": "beach", "env:b": 3 } },
    });

    expect(profile.ambiance).toEqual({
      mode: "random",
      same: "tokyo",
      perProject: { "env:a": "beach" },
    });
  });

  it("reads an ambiance choice that is not an object as the default one", () => {
    expect(migrateCodeDeskProfile({ version: 1, ambiance: "tokyo" }).ambiance).toEqual(
      EMPTY_PROFILE.ambiance,
    );
  });

  // A later version may draw ambiances this one does not: syncing must not erase the pick.
  it("keeps an ambiance id this version may not know", () => {
    const ambiance = { mode: "same", same: "moonBase", perProject: { "env:a": "moonBase" } };

    expect(migrateCodeDeskProfile({ version: 1, ambiance }).ambiance).toEqual(ambiance);
  });

  it("keeps each pinned project once and drops what is not a key", () => {
    const profile = migrateCodeDeskProfile({
      version: 1,
      pinnedProjects: ["env:a", 4, null, "env:b", "env:a"],
    });

    expect(profile.pinnedProjects).toEqual(["env:a", "env:b"]);
  });

  it("keeps the rest of the profile when the pins are not a list", () => {
    const profile = migrateCodeDeskProfile({ version: 1, crew: [ADA], pinnedProjects: "env:a" });

    expect(profile).toEqual({ ...EMPTY_PROFILE, crew: [ADA] });
  });

  // A later version may draw pets and homes this one does not: syncing must not erase the pick.
  it("keeps a pet species and a home this version may not know", () => {
    const profile = migrateCodeDeskProfile({
      version: 1,
      pet: { species: "phoenix", variant: "ember" },
      home: "lighthouse",
    });

    expect(profile.pet).toEqual({ species: "phoenix", variant: "ember" });
    expect(profile.home).toBe("lighthouse");
  });

  it("drops the unreadable fields of a pet and keeps the pet", () => {
    const profile = migrateCodeDeskProfile({
      version: 1,
      pet: { species: "fox", variant: "", name: 7, colors: { fur: "orange", eyes: "#AABBCC" } },
    });

    expect(profile.pet).toEqual({ species: "fox", colors: { eyes: "#aabbcc" } });
  });

  it.each([{ name: "Rex" }, "cat", { species: "" }])(
    "reads the pet %j as the default one",
    (pet) => {
      expect(migrateCodeDeskProfile({ version: 1, pet }).pet).toEqual(EMPTY_PROFILE.pet);
    },
  );

  it("reads an uppercase colour as its lowercase", () => {
    const profile = migrateCodeDeskProfile({
      version: 1,
      crew: [{ ...ADA, look: { ...ADA.look, topColor: "#C94F4F", skin: "#AbCdEf" } }],
    });

    expect(profile.crew[0]?.look.topColor).toBe("#c94f4f");
    expect(profile.crew[0]?.look.skin).toBe("#abcdef");
  });

  it.each([undefined, null])("reads %j as the default profile", (input) => {
    expect(decodeStoredCodeDeskProfile(input)).toEqual(EMPTY_PROFILE);
  });

  it.each(["profile", 1, [], {}, { version: 0 }, { version: "1" }, { version: 2, crew: [] }])(
    "keeps %j as an unreadable profile",
    (input) => {
      expect(decodeStoredCodeDeskProfile(input)).toEqual({ unreadable: input });
    },
  );
});

describe("CodeDesk client settings", () => {
  it("decodes settings saved before CodeDesk as the classic interface", () => {
    const settings = decodeClientSettings({ chatWidth: "wide" });

    expect(settings.chatWidth).toBe("wide");
    expect(settings.codedeskMode).toBe("classic");
    expect(settings.codedeskProfile).toEqual(EMPTY_PROFILE);
  });

  it("keeps the other settings when the stored profile is unreadable", () => {
    const settings = decodeClientSettings({
      chatWidth: "wide",
      codedeskMode: "codedesk",
      codedeskProfile: { version: 99, desk: "unknown" },
    });

    expect(settings.chatWidth).toBe("wide");
    expect(settings.codedeskMode).toBe("codedesk");
  });

  it("saves a newer profile back untouched", () => {
    const newer = { version: 2, desk: "unknown" };
    const saved = decodeClientSettings({ chatWidth: "wide", codedeskProfile: newer });

    const encoded = JSON.parse(encodeClientSettingsJson({ ...saved, chatWidth: "full" }));

    expect(encoded.codedeskProfile).toEqual(newer);
  });

  it("survives a save and reload", () => {
    const profile = {
      version: 1,
      crew: [ADA],
      assignments: { "env:thread": "m1" },
      ambiance: { mode: "perProject", same: "office", perProject: { "env:a": "tokyo" } },
      pinnedProjects: ["env:a"],
      pet: null,
      home: "loft",
      hideNames: false,
      officeLife: true,
      festivals: true,
    };
    const saved = decodeClientSettings({ codedeskMode: "codedesk", codedeskProfile: profile });

    const reloaded = decodeClientSettingsJson(encodeClientSettingsJson(saved));

    expect(reloaded.codedeskMode).toBe("codedesk");
    expect(reloaded.codedeskProfile).toEqual(profile);
  });
});
