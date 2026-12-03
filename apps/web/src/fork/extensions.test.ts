import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

function createStorage() {
  const store = new Map<string, string>();
  return {
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
    removeItem: (key: string) => void store.delete(key),
    setItem: (key: string, value: string) => void store.set(key, value),
  } satisfies Storage;
}

const STORAGE_KEY = "t3code:fork-extensions:v1";

describe("fork extensions store", () => {
  let storage: ReturnType<typeof createStorage>;
  let target: EventTarget;

  beforeEach(() => {
    vi.resetModules();
    storage = createStorage();
    target = new EventTarget();
    vi.stubGlobal("window", {
      localStorage: storage,
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
      dispatchEvent: target.dispatchEvent.bind(target),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("enables every extension until it is turned off", async () => {
    const { isForkExtensionEnabled, setForkExtensionEnabled } = await import("./extensions");

    expect(isForkExtensionEnabled("sidebar-sort")).toBe(true);
    setForkExtensionEnabled("sidebar-sort", false);

    expect(isForkExtensionEnabled("sidebar-sort")).toBe(false);
    expect(isForkExtensionEnabled("confirm-stop")).toBe(true);
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!)).toEqual({
      enabled: { "sidebar-sort": false },
      config: {},
    });
  });

  it("picks up a change another window stored", async () => {
    const { isForkExtensionEnabled } = await import("./extensions");
    expect(isForkExtensionEnabled("usage-spent")).toBe(true);

    storage.setItem(STORAGE_KEY, JSON.stringify({ enabled: { "usage-spent": false }, config: {} }));
    target.dispatchEvent(Object.assign(new Event("storage"), { key: STORAGE_KEY }));

    expect(isForkExtensionEnabled("usage-spent")).toBe(false);
  });

  it("falls back to enabled when the stored value is corrupt", async () => {
    storage.setItem(STORAGE_KEY, "not json");
    const { isForkExtensionEnabled } = await import("./extensions");

    expect(isForkExtensionEnabled("hide-image-chip")).toBe(true);
  });

  it("claims an upstream release once and keeps the chosen project", async () => {
    const { claimUpstreamAutoStart, setUpstreamUpdatesConfig } = await import("./extensions");
    setUpstreamUpdatesConfig({ environmentId: "env", projectId: "project" });

    expect(claimUpstreamAutoStart("v0.0.6")).toBe(true);
    expect(claimUpstreamAutoStart("v0.0.6")).toBe(false);
    setUpstreamUpdatesConfig({ autoStart: false });

    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).config["upstream-updates"]).toEqual({
      environmentId: "env",
      projectId: "project",
      startedTag: "v0.0.6",
      autoStart: false,
    });
    expect(claimUpstreamAutoStart("v0.0.7")).toBe(true);
  });
});
