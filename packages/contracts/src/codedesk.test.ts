import { describe, expect, it } from "vite-plus/test";
import * as Schema from "effect/Schema";

import { migrateCodeDeskProfile } from "./codedesk.ts";
import { ClientSettingsSchema } from "./settings.ts";

const decodeClientSettings = Schema.decodeUnknownSync(ClientSettingsSchema);
const encodeClientSettingsJson = Schema.encodeSync(Schema.fromJsonString(ClientSettingsSchema));
const decodeClientSettingsJson = Schema.decodeUnknownSync(
  Schema.fromJsonString(ClientSettingsSchema),
);

describe("migrateCodeDeskProfile", () => {
  it("keeps a valid version 1 profile", () => {
    expect(migrateCodeDeskProfile({ version: 1 })).toEqual({ version: 1 });
  });

  it.each([undefined, null, "profile", 1, [], {}, { version: 0 }, { version: "1" }])(
    "falls back to the default profile for %j",
    (input) => {
      expect(migrateCodeDeskProfile(input)).toEqual({ version: 1 });
    },
  );
});

describe("CodeDesk client settings", () => {
  it("decodes settings saved before CodeDesk as the classic interface", () => {
    const settings = decodeClientSettings({ chatWidth: "wide" });

    expect(settings.chatWidth).toBe("wide");
    expect(settings.codedeskMode).toBe("classic");
    expect(settings.codedeskProfile).toEqual({ version: 1 });
  });

  it("keeps the other settings when the stored profile is unreadable", () => {
    const settings = decodeClientSettings({
      chatWidth: "wide",
      codedeskMode: "codedesk",
      codedeskProfile: { version: 99, desk: "unknown" },
    });

    expect(settings.chatWidth).toBe("wide");
    expect(settings.codedeskMode).toBe("codedesk");
    expect(settings.codedeskProfile).toEqual({ version: 1 });
  });

  it("survives a save and reload", () => {
    const saved = decodeClientSettings({ codedeskMode: "codedesk" });

    const reloaded = decodeClientSettingsJson(encodeClientSettingsJson(saved));

    expect(reloaded.codedeskMode).toBe("codedesk");
    expect(reloaded.codedeskProfile).toEqual({ version: 1 });
  });
});
