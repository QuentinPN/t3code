import { describe, expect, it } from "vite-plus/test";
import * as Schema from "effect/Schema";

import { DEFAULT_LOOK, decodeStoredCodeDeskProfile, type CodeDeskProfile } from "./codedesk.ts";
import { ClientSettingsSchema } from "./settings.ts";

const decodeClientSettings = Schema.decodeUnknownSync(ClientSettingsSchema);
const encodeClientSettingsJson = Schema.encodeSync(Schema.fromJsonString(ClientSettingsSchema));
const decodeClientSettingsJson = Schema.decodeUnknownSync(
  Schema.fromJsonString(ClientSettingsSchema),
);

const EMPTY_PROFILE = { version: 1, crew: [], assignments: {} };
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

    expect(profile).toEqual({ version: 1, crew: [ADA], assignments: {} });
  });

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
    const profile = { version: 1, crew: [ADA], assignments: { "env:thread": "m1" } };
    const saved = decodeClientSettings({ codedeskMode: "codedesk", codedeskProfile: profile });

    const reloaded = decodeClientSettingsJson(encodeClientSettingsJson(saved));

    expect(reloaded.codedeskMode).toBe("codedesk");
    expect(reloaded.codedeskProfile).toEqual(profile);
  });
});
