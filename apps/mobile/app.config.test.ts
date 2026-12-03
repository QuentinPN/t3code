import { afterEach, expect, it, vi } from "vite-plus/test";

// Keep config parsing independent of local env files and build credentials.
vi.mock("../../scripts/lib/public-config.ts", () => ({
  loadRepoEnv: () => ({ APP_VARIANT: process.env.APP_VARIANT }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
});

async function loadConfig(variant: string | undefined) {
  vi.resetModules();
  vi.stubEnv("APP_VARIANT", variant);
  return (await import("./app.config.ts")).default;
}

it.each(["prod"])("rejects APP_VARIANT=%j before selecting production IDs", async (value) => {
  await expect(loadConfig(value)).rejects.toThrow(
    "APP_VARIANT must be development, preview, or production.",
  );
});

it.each([undefined, "production"])(
  "builds the fork's Android app for APP_VARIANT=%j",
  async (value) => {
    const config = await loadConfig(value);
    expect(config.android?.package).toBe("com.quentinpn.t3code");
    expect(config.scheme).toBe("t3fork");
    // The fork cannot verify app.t3.codes, so it claims no App Links there.
    expect(config.android?.intentFilters ?? []).toEqual([]);
  },
);
