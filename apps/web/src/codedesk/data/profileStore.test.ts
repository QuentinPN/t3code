import { DEFAULT_LOOK } from "@t3tools/contracts";
import { ClientSettingsSchema, type ClientSettings } from "@t3tools/contracts/settings";
import * as Schema from "effect/Schema";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const persistence = vi.hoisted(() => ({
  getClientSettings: vi.fn<() => Promise<ClientSettings | null>>(),
  setClientSettings: vi.fn<(settings: ClientSettings) => Promise<void>>(),
}));

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- fork test written before this rule; it stubs one module boundary.
vi.mock("~/localApi", () => ({
  ensureLocalApi: () => ({ persistence }),
}));

import { __resetClientSettingsPersistenceForTests } from "../../hooks/useSettings";
import { updateCodeDeskProfile } from "./profileStore";

const decodeClientSettings = Schema.decodeSync(ClientSettingsSchema);
const stored = (codedeskProfile: unknown) => decodeClientSettings({ codedeskProfile });
const ADA = { id: "ada", name: "Ada", look: DEFAULT_LOOK };

beforeEach(() => {
  persistence.setClientSettings.mockReset().mockResolvedValue(undefined);
  __resetClientSettingsPersistenceForTests();
});

describe("updateCodeDeskProfile", () => {
  it("saves the change to a profile this version reads", async () => {
    persistence.getClientSettings.mockReset().mockResolvedValue(stored({ version: 1 }));

    const written = await updateCodeDeskProfile((profile) => ({ ...profile, crew: [ADA] }));

    expect(written).toBe(true);
    expect(persistence.setClientSettings.mock.lastCall?.[0].codedeskProfile).toMatchObject({
      crew: [ADA],
    });
  });

  it("never writes over a profile from a newer version", async () => {
    const newer = { version: 2, crew: "a later shape" };
    persistence.getClientSettings.mockReset().mockResolvedValue(stored(newer));

    const written = await updateCodeDeskProfile((profile) => ({ ...profile, crew: [ADA] }));

    expect(written).toBe(false);
    for (const [settings] of persistence.setClientSettings.mock.calls) {
      expect(settings.codedeskProfile).toEqual({ unreadable: newer });
    }
  });
});
