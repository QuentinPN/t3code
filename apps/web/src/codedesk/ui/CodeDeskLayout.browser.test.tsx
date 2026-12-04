import { createMemoryHistory } from "@tanstack/react-router";
import type { CodeDeskMode } from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";

import { AppRoot } from "~/AppRoot";
import {
  __resetClientSettingsPersistenceForTests,
  __setClientSettingsForTests,
} from "~/hooks/useSettings";
import { ensureLocalApi } from "~/localApi";
import { Route as DraftRoute } from "~/routes/_chat.draft.$draftId";
import * as primaryAuth from "~/environments/primary/auth";
import { getRouter } from "~/router";
import { useUiStateStore } from "~/uiStateStore";
import {
  ENVIRONMENT_ID,
  emitWelcome,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../../test/fakeEnvironment";
import { render } from "../../../test/render";

vi.mock("~/environments/primary/auth", { spy: true });
vi.mock("~/components/ThreadRouteView", () => ({ ThreadRouteView: () => <p>Thread view</p> }));

vi.mock(
  "../../../../../packages/client-runtime/src/connection/driver.ts",
  async (importOriginal) => {
    const [actual, { fakeDriver }, Layer] = await Promise.all([
      importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
      import("../../../test/fakeEnvironment"),
      import("effect/Layer"),
    ]);
    return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
  },
);

async function renderApp(mode: CodeDeskMode | "unloaded", path: string) {
  const thread = threadWithHistory("codedesk-thread", 1);
  const environment = installFakeEnvironment([thread]);
  const settings = {
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
    codedeskMode: mode === "unloaded" ? ("codedesk" as const) : mode,
  };
  const savedSettings = Promise.withResolvers<typeof settings>();
  const readSettings = vi
    .spyOn(ensureLocalApi().persistence, "getClientSettings")
    .mockReturnValue(savedSettings.promise);
  if (mode === "unloaded") __resetClientSettingsPersistenceForTests();
  else __setClientSettingsForTests(settings);
  const auth = vi
    .spyOn(primaryAuth, "resolveInitialServerAuthGateState")
    .mockResolvedValue({ status: "authenticated" });
  await page.viewport(1400, 900);
  const router = getRouter(
    createMemoryHistory({ initialEntries: [path.replace("$thread", thread.id)] }),
  );
  await router.load();
  const screen = await render(<AppRoot router={router} />, { router: false });
  // Projects are listed once the environment shell has bootstrapped.
  if (mode !== "unloaded") {
    await expect.element(page.getByText(thread.title).first()).toBeVisible();
  }
  return {
    screen,
    router,
    threadTitle: thread.title,
    threadId: thread.id,
    loadSettings: () => savedSettings.resolve(settings),
    async [Symbol.asyncDispose]() {
      await screen[Symbol.asyncDispose]();
      readSettings.mockRestore();
      auth.mockRestore();
      environment[Symbol.dispose]();
    },
  };
}

it("starts a draft from the index in Classic", async () => {
  await using app = await renderApp("classic", "/");

  await vi.waitFor(() => expect(app.router.state.location.pathname).toMatch(/^\/draft\//));
});

it("shows the scene and starts no draft from the index in CodeDesk", async () => {
  await using app = await renderApp("codedesk", "/");

  await expect.element(page.getByRole("region", { name: "CodeDesk scene" })).toBeVisible();
  expect(app.router.state.location.pathname).toBe("/");
  await expect.element(page.getByText("Thread view")).not.toBeInTheDocument();
});

it("opens a thread beside the scene and closes back to the scene in CodeDesk", async () => {
  await using app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  await expect.element(page.getByText("Thread view")).toBeVisible();
  await expect.element(page.getByRole("region", { name: "CodeDesk scene" })).toBeVisible();

  await page.getByRole("button", { name: "Close thread" }).click();

  await vi.waitFor(() => expect(app.router.state.location.pathname).toBe("/"));
  await expect.element(page.getByText("Thread view")).not.toBeInTheDocument();
  await expect.element(page.getByRole("region", { name: "CodeDesk scene" })).toBeVisible();
});

it("starts no draft from the index while saved CodeDesk settings are loading", async () => {
  await using app = await renderApp("unloaded", "/");
  // The first-run gate holds the app shell, and so the Classic index, until settings are read.
  app.loadSettings();

  await expect.element(page.getByRole("region", { name: "CodeDesk scene" })).toBeVisible();
  await expect.element(page.getByText(app.threadTitle).first()).toBeVisible();
  expect(app.router.state.location.pathname).toBe("/");
});

it("stays on the scene when the server welcomes with its startup thread in CodeDesk", async () => {
  await using app = await renderApp("codedesk", "/");
  await expect.element(page.getByRole("region", { name: "CodeDesk scene" })).toBeVisible();
  // The welcome expands the startup project, then would navigate.
  const expanded = vi.spyOn(useUiStateStore.getState(), "setProjectExpanded");

  await vi.waitFor(() => emitWelcome(app.threadId));

  await vi.waitFor(() => expect(expanded).toHaveBeenCalled());
  expanded.mockRestore();
  expect(app.router.latestLocation.pathname).toBe("/");
});

it("keeps the scene mounted while a draft route is still loading in CodeDesk", async () => {
  await using app = await renderApp("codedesk", "/");
  const region = page.getByRole("region", { name: "CodeDesk scene" });
  await expect.element(region).toBeVisible();
  const scene = region.element();
  const gate = Promise.withResolvers<void>();
  DraftRoute.options.beforeLoad = () => gate.promise;
  using _restore = {
    [Symbol.dispose]: () => {
      delete DraftRoute.options.beforeLoad;
    },
  };

  const navigation = app.router.navigate({ to: "/draft/$draftId", params: { draftId: "draft-1" } });

  await vi.waitFor(() => expect(app.router.state.location.pathname).toBe("/draft/draft-1"));
  expect(app.router.state.matches.some((match) => match.routeId === "/_chat/")).toBe(true);
  expect(region.element()).toBe(scene);
  gate.resolve();
  await navigation;
  expect(region.element()).toBe(scene);
});

it("shows the thread the keyboard reaches and opens it with Enter in CodeDesk", async () => {
  // The fake thread was last active at 2026-03-17T19:12:28Z; a character stays 24 hours.
  vi.setSystemTime(new Date("2026-03-17T19:30:00.000Z"));
  using _clock = { [Symbol.dispose]: () => vi.useRealTimers() };
  await using app = await renderApp("codedesk", "/");
  // The scene's button for the thread adds its state after the title; the sidebar's does not.
  const character = page.getByRole("button", { name: new RegExp(`^${app.threadTitle} \\(`) });
  await vi.waitFor(() => expect(character.elements()).toHaveLength(1), { timeout: 5_000 });
  // A screen-reader-only button is a 1px box.
  const width = () => character.element().getBoundingClientRect().width;
  expect(width()).toBeLessThanOrEqual(1);

  character.element().focus();
  await userEvent.keyboard("{Tab}");
  await userEvent.keyboard("{Shift>}{Tab}{/Shift}");

  await vi.waitFor(() => expect(width()).toBeGreaterThan(20));
  await userEvent.keyboard("{Enter}");
  await vi.waitFor(() =>
    expect(app.router.state.location.pathname).toBe(`/${ENVIRONMENT_ID}/${app.threadId}`),
  );
});

it("zooms into the break room and back out from the toolbar in CodeDesk", async () => {
  await using _app = await renderApp("codedesk", "/");
  const globalView = page.getByRole("button", { name: "Global view" });
  const breakRoom = page.getByRole("button", { name: "Break room" });
  const roomFilter = page.getByRole("group", { name: "Rooms shown" });
  await expect.element(globalView).toHaveAttribute("aria-pressed", "true");
  await expect.element(roomFilter).toBeVisible();

  await breakRoom.click();

  await expect.element(breakRoom).toHaveAttribute("aria-pressed", "true");
  await expect.element(globalView).toHaveAttribute("aria-pressed", "false");
  await expect.element(roomFilter).not.toBeInTheDocument();

  await globalView.click();

  await expect.element(globalView).toHaveAttribute("aria-pressed", "true");
  await expect.element(roomFilter).toBeVisible();
});

it("opens the team editor from the toolbar in CodeDesk", async () => {
  await using app = await renderApp("codedesk", "/");

  await page.getByRole("button", { name: "Team" }).click();

  await vi.waitFor(() => {
    expect(app.router.state.location.pathname).toBe("/settings/codedesk");
    expect(app.router.state.location.search).toMatchObject({ team: "edit" });
  });
});

it("opens the command palette from the toolbar in CodeDesk", async () => {
  await using _app = await renderApp("codedesk", "/");

  await page.getByRole("button", { name: "Command palette" }).click();

  await vi.waitFor(() => expect(document.querySelector("[data-command-palette]")).not.toBeNull());
});

it("shows no Updates button in the toolbar while nothing waits in CodeDesk", async () => {
  await using _app = await renderApp("codedesk", "/");
  const toolbar = page.getByRole("group", { name: "Shortcuts" });
  await expect.element(toolbar.getByRole("button", { name: "Settings" })).toBeVisible();

  await expect.element(toolbar.getByRole("button", { name: "Updates" })).not.toBeInTheDocument();
});
