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
import { defaultWindowRect, THREAD_WINDOW } from "../model/floatingWindow";
import { snapToGrid } from "../model/magneticGrid";

const THREAD_DISPLAY_KEY = "t3code:codedesk:thread-display";
const THREAD_WINDOW_KEY = "t3code:codedesk:thread-window";

function useThreadDisplay(display: "window" | "panel") {
  localStorage.setItem(THREAD_DISPLAY_KEY, JSON.stringify(display));
  return {
    [Symbol.dispose]: () => {
      localStorage.removeItem(THREAD_DISPLAY_KEY);
      localStorage.removeItem(THREAD_WINDOW_KEY);
    },
  };
}

const SIDEBAR_DISPLAY_KEY = "t3code:codedesk:sidebar-display";
const SIDEBAR_OPEN_KEY = "chat_thread_sidebar_open";

function useSidebarDisplay(display: "window" | "panel") {
  localStorage.setItem(SIDEBAR_DISPLAY_KEY, JSON.stringify(display));
  return {
    [Symbol.dispose]: () => {
      localStorage.removeItem(SIDEBAR_DISPLAY_KEY);
      localStorage.removeItem(SIDEBAR_OPEN_KEY);
    },
  };
}

/** The window's rect relative to the scene it floats over, and that scene's size. */
function windowPlacement() {
  const dialog = page.getByRole("dialog", { name: "Thread" }).element();
  const box = dialog.getBoundingClientRect();
  const scene = (dialog.parentElement as HTMLElement).getBoundingClientRect();
  return {
    rect: {
      x: box.left - scene.left,
      y: box.top - scene.top,
      width: box.width,
      height: box.height,
    },
    scene: { width: scene.width, height: scene.height },
  };
}

function dragGrip(dx: number, dy: number) {
  const grip = page.getByRole("button", { name: "Move thread window" }).element();
  const start = grip.getBoundingClientRect();
  const x = start.left + 10;
  const y = start.top + 5;
  grip.dispatchEvent(
    new PointerEvent("pointerdown", { clientX: x, clientY: y, button: 0, bubbles: true }),
  );
  window.dispatchEvent(new PointerEvent("pointermove", { clientX: x + dx, clientY: y + dy }));
  window.dispatchEvent(new PointerEvent("pointerup", { clientX: x + dx, clientY: y + dy }));
}

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- fork test written before this rule; it stubs one module boundary.
vi.mock("~/environments/primary/auth", { spy: true });
// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- fork test written before this rule; it stubs one module boundary.
vi.mock("~/components/ThreadRouteView", async () => {
  const { Menu, MenuItem, MenuPopup, MenuTrigger } = await import("~/components/ui/menu");
  return {
    ThreadRouteView: () => (
      <div>
        <header data-chat-header className="drag-region">
          Thread header
        </header>
        <header>Panel header</header>
        <p>Thread view</p>
        <div className="sticky top-0 bg-background">Sticky row</div>
        <div className="fixed right-0 bottom-0">Fixed overlay</div>
        <Menu>
          <MenuTrigger>Thread menu</MenuTrigger>
          <MenuPopup>
            <MenuItem>Menu item</MenuItem>
          </MenuPopup>
        </Menu>
        <div data-chat-composer-stack>
          <textarea aria-label="Composer" />
        </div>
      </div>
    ),
  };
});

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- fork test written before this rule; it stubs one module boundary.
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
  using _display = useThreadDisplay("panel");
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
  // The scene's button names the character before the title and its state after; the sidebar's does not.
  const character = page.getByRole("button", { name: new RegExp(` · ${app.threadTitle} \\(`) });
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
  await expect.element(globalView).toHaveAttribute("aria-pressed", "true");

  await breakRoom.click();

  await expect.element(breakRoom).toHaveAttribute("aria-pressed", "true");
  await expect.element(globalView).toHaveAttribute("aria-pressed", "false");

  await globalView.click();

  await expect.element(globalView).toHaveAttribute("aria-pressed", "true");
});

it("opens the team editor over the office from the toolbar in CodeDesk", async () => {
  await using app = await renderApp("codedesk", "/");

  await page.getByRole("button", { name: "Team" }).click();

  await expect.element(page.getByRole("button", { name: "Add member" })).toBeVisible();
  await expect.element(page.getByRole("region", { name: "CodeDesk scene" })).toBeInTheDocument();
  expect(app.router.state.location.pathname).toBe("/");
});

it("opens the command palette from the toolbar in CodeDesk", async () => {
  await using _app = await renderApp("codedesk", "/");

  await page.getByRole("textbox", { name: "Command palette" }).click();

  await vi.waitFor(() => expect(document.querySelector("[data-command-palette]")).not.toBeNull());
});

it("shows no Updates button in the toolbar while nothing waits in CodeDesk", async () => {
  await using _app = await renderApp("codedesk", "/");
  const toolbar = page.getByRole("group", { name: "Shortcuts" });
  await expect.element(toolbar.getByRole("button", { name: "Settings" })).toBeVisible();

  await expect.element(toolbar.getByRole("button", { name: "Updates" })).not.toBeInTheDocument();
});

it("opens a thread in a floating window over the scene in CodeDesk", async () => {
  using _display = useThreadDisplay("window");
  await using _app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);

  const dialog = page.getByRole("dialog", { name: "Thread" });
  await expect.element(dialog).toBeVisible();
  await expect.element(dialog.getByText("Thread view")).toBeVisible();
  await expect.element(page.getByRole("region", { name: "CodeDesk scene" })).toBeVisible();
  await expect
    .element(page.getByRole("separator", { name: "Resize thread panel" }))
    .not.toBeInTheDocument();
});

it("closes the floating window with Close thread", async () => {
  using _display = useThreadDisplay("window");
  await using app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  await expect.element(page.getByRole("dialog", { name: "Thread" })).toBeVisible();

  await page.getByRole("button", { name: "Close thread" }).click();

  await vi.waitFor(() => expect(app.router.state.location.pathname).toBe("/"));
  await expect.element(page.getByRole("dialog", { name: "Thread" })).not.toBeInTheDocument();
});

it("closes the floating window with Escape", async () => {
  using _display = useThreadDisplay("window");
  await using app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  await expect.element(page.getByRole("dialog", { name: "Thread" })).toBeVisible();

  page.getByRole("button", { name: "Move thread window" }).element().focus();
  await userEvent.keyboard("{Escape}");

  await vi.waitFor(() => expect(app.router.state.location.pathname).toBe("/"));
});

it("keeps the floating window open on an Escape typed in the composer", async () => {
  using _display = useThreadDisplay("window");
  await using app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  await page.getByRole("textbox", { name: "Composer" }).click();

  await userEvent.keyboard("{Escape}");

  expect(app.router.state.location.pathname).toBe(`/${ENVIRONMENT_ID}/${app.threadId}`);
  await expect.element(page.getByRole("dialog", { name: "Thread" })).toBeVisible();
});

it("remembers where the floating window was moved", async () => {
  using _display = useThreadDisplay("window");
  await using app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  await expect.element(page.getByRole("dialog", { name: "Thread" })).toBeVisible();
  const before = windowPlacement().rect;

  dragGrip(-100, 50);
  await vi.waitFor(() =>
    expect(windowPlacement().rect.x).toBeCloseTo(snapToGrid(before.x - 100), 0),
  );
  const moved = windowPlacement().rect;
  await page.getByRole("button", { name: "Close thread" }).click();
  await vi.waitFor(() => expect(app.router.state.location.pathname).toBe("/"));
  await app.router.navigate({
    to: "/$environmentId/$threadId",
    params: { environmentId: ENVIRONMENT_ID, threadId: app.threadId },
  });

  await expect.element(page.getByRole("dialog", { name: "Thread" })).toBeVisible();
  const reopened = windowPlacement().rect;
  expect(reopened.x).toBeCloseTo(moved.x, 0);
  expect(reopened.y).toBeCloseTo(moved.y, 0);
});

it("keeps the floating window in place when the shown thread changes", async () => {
  using _display = useThreadDisplay("window");
  await using app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  const dialog = page.getByRole("dialog", { name: "Thread" });
  await expect.element(dialog).toBeVisible();
  dragGrip(-120, 30);
  await vi.waitFor(() => expect(localStorage.getItem(THREAD_WINDOW_KEY)).not.toBeNull());
  const moved = windowPlacement().rect;
  const element = dialog.element();

  await app.router.navigate({ to: "/draft/$draftId", params: { draftId: "draft-1" } });

  await vi.waitFor(() => expect(app.router.state.location.pathname).toBe("/draft/draft-1"));
  expect(dialog.element()).toBe(element);
  expect(windowPlacement().rect.x).toBeCloseTo(moved.x, 0);
});

it("puts the floating window back with a double-click on its grip", async () => {
  using _display = useThreadDisplay("window");
  await using _app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  await expect.element(page.getByRole("dialog", { name: "Thread" })).toBeVisible();
  dragGrip(-150, 40);
  await vi.waitFor(() => expect(localStorage.getItem(THREAD_WINDOW_KEY)).not.toBeNull());

  await page.getByRole("button", { name: "Move thread window" }).dblClick();

  await vi.waitFor(() => {
    const { rect, scene } = windowPlacement();
    const expected = defaultWindowRect(THREAD_WINDOW, scene);
    expect(rect.x).toBeCloseTo(expected.x, 0);
    expect(rect.y).toBeCloseTo(expected.y, 0);
  });
});

it("ends a drag of the floating window when the pointer is cancelled", async () => {
  using _display = useThreadDisplay("window");
  await using _app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  await expect.element(page.getByRole("dialog", { name: "Thread" })).toBeVisible();
  const grip = page.getByRole("button", { name: "Move thread window" }).element();
  const start = grip.getBoundingClientRect();
  grip.dispatchEvent(
    new PointerEvent("pointerdown", {
      clientX: start.left + 10,
      clientY: start.top + 5,
      button: 0,
      bubbles: true,
    }),
  );
  window.dispatchEvent(new PointerEvent("pointercancel"));

  window.dispatchEvent(
    new PointerEvent("pointermove", { clientX: start.left - 90, clientY: start.top + 5 }),
  );
  window.dispatchEvent(
    new PointerEvent("pointerup", { clientX: start.left - 90, clientY: start.top + 5 }),
  );

  expect(localStorage.getItem(THREAD_WINDOW_KEY)).toBeNull();
});

it("keeps the thread header from dragging the desktop window", async () => {
  using _display = useThreadDisplay("window");
  await using _app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  const header = page.getByText("Thread header");
  await expect.element(header).toBeVisible();

  expect(getComputedStyle(header.element()).getPropertyValue("-webkit-app-region")).toBe("no-drag");
});

it("saves nothing when the grip barely moves under a click", async () => {
  using _display = useThreadDisplay("window");
  await using _app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  await expect.element(page.getByRole("dialog", { name: "Thread" })).toBeVisible();

  dragGrip(1, 1);

  expect(localStorage.getItem(THREAD_WINDOW_KEY)).toBeNull();
});

it("resolves the window's derived tokens against its dark palette", async () => {
  using _display = useThreadDisplay("window");
  await using _app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  const dialog = page.getByRole("dialog", { name: "Thread" });
  await expect.element(dialog).toBeVisible();
  const token = (name: string) => getComputedStyle(dialog.element()).getPropertyValue(name);

  expect(token("--ring")).toBe(token("--primary"));
  expect(token("--placeholder")).toBe(token("--muted-foreground"));
});

it("opens the window's menus in its dark palette", async () => {
  using _display = useThreadDisplay("window");
  await using _app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  const dialog = page.getByRole("dialog", { name: "Thread" });
  await expect.element(dialog).toBeVisible();

  await page.getByRole("button", { name: "Thread menu" }).click();

  const item = page.getByRole("menuitem", { name: "Menu item" });
  await expect.element(item).toBeVisible();
  expect(getComputedStyle(item.element()).getPropertyValue("--popover-foreground")).toBe(
    getComputedStyle(dialog.element()).getPropertyValue("--foreground"),
  );
});

it("keeps a sticky row opaque so the timeline does not show through it", async () => {
  using _display = useThreadDisplay("window");
  await using _app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  const row = page.getByText("Sticky row");
  await expect.element(row).toBeVisible();

  const fill = getComputedStyle(row.element()).backgroundColor;
  expect(fill).not.toBe("rgba(0, 0, 0, 0)");
  expect(fill).not.toMatch(/rgba\(.*, 0(\.\d+)?\)$/);
});

it("hides only the chat header in a draft window", async () => {
  using _display = useThreadDisplay("window");
  await using app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  await expect.element(page.getByRole("dialog", { name: "Thread" })).toBeVisible();

  await app.router.navigate({ to: "/draft/$draftId", params: { draftId: "draft-1" } });

  await expect.element(page.getByText("Thread header")).not.toBeVisible();
  await expect.element(page.getByText("Panel header")).toBeVisible();
});

it("keeps the thread's fixed elements inside the window", async () => {
  using _display = useThreadDisplay("window");
  await using _app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  const overlay = page.getByText("Fixed overlay");
  await expect.element(overlay).toBeInTheDocument();

  const box = overlay.element().getBoundingClientRect();
  const frame = page.getByRole("dialog", { name: "Thread" }).element().getBoundingClientRect();
  expect(box.right).toBeLessThanOrEqual(frame.right);
  expect(box.bottom).toBeLessThanOrEqual(frame.bottom);
});

it("floats the thread list over the scene instead of docking it in CodeDesk", async () => {
  using _display = useSidebarDisplay("window");
  await using app = await renderApp("codedesk", "/");

  const threads = page.getByRole("navigation", { name: "Threads" });
  await expect.element(threads).toBeVisible();
  expect(threads.elements()).toHaveLength(1);
  await expect.element(threads).toHaveAttribute("data-codedesk-window", "sidebar");
  await expect.element(threads.getByText(app.threadTitle)).toBeVisible();
  expect(document.querySelector("[data-app-sidebar]")).toBeNull();
});

it("docks the thread list when the sidebar display is Side panel in CodeDesk", async () => {
  using _display = useSidebarDisplay("panel");
  await using _app = await renderApp("codedesk", "/");
  await expect.element(page.getByRole("region", { name: "CodeDesk scene" })).toBeVisible();

  const threads = page.getByRole("navigation", { name: "Threads" });
  await expect.element(threads).toHaveAttribute("data-app-sidebar");
  expect(document.querySelector("[data-codedesk-window=sidebar]")).toBeNull();
});

it("docks the thread list again on a page without the scene in CodeDesk", async () => {
  using _display = useSidebarDisplay("window");
  await using app = await renderApp("codedesk", "/");
  await expect
    .element(page.getByRole("navigation", { name: "Threads" }))
    .toHaveAttribute("data-codedesk-window", "sidebar");

  await app.router.navigate({ to: "/workflows" });

  await expect
    .element(page.getByRole("region", { name: "CodeDesk scene" }))
    .not.toBeInTheDocument();
  await expect
    .element(page.getByRole("navigation", { name: "Threads" }))
    .toHaveAttribute("data-app-sidebar");
});

it("hides the floating thread list when closed and shows it again from the toggle", async () => {
  using _display = useSidebarDisplay("window");
  await using _app = await renderApp("codedesk", "/");
  const threads = page.getByRole("navigation", { name: "Threads" });
  await expect.element(threads).toBeVisible();
  const frame = threads.element();

  await page.getByRole("button", { name: "Close sidebar" }).click();

  await vi.waitFor(() => expect(frame).not.toBeVisible());
  expect(document.querySelector("[data-app-sidebar]")).toBeNull();

  await page.getByRole("button", { name: "Toggle main sidebar" }).click();

  await expect.element(threads).toBeVisible();
});

it("brings the pressed window in front of the other", async () => {
  using _display = useThreadDisplay("window");
  using _sidebar = useSidebarDisplay("window");
  await using app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  const thread = page.getByRole("dialog", { name: "Thread" });
  const threads = page.getByRole("navigation", { name: "Threads" });
  await expect.element(thread).toBeVisible();
  await expect.element(threads).toBeVisible();
  const zIndex = (element: Element) => Number(getComputedStyle(element).zIndex);
  const press = (element: Element) =>
    element.dispatchEvent(new PointerEvent("pointerdown", { button: 0, bubbles: true }));

  press(threads.getByText(app.threadTitle).first().element());

  await vi.waitFor(() =>
    expect(zIndex(threads.element())).toBeGreaterThan(zIndex(thread.element())),
  );

  press(thread.getByText("Thread view").element());

  await vi.waitFor(() =>
    expect(zIndex(thread.element())).toBeGreaterThan(zIndex(threads.element())),
  );
});

it("keeps the scene's toolbar clear of the sidebar toggle while the thread list floats", async () => {
  using _display = useSidebarDisplay("window");
  await using _app = await renderApp("codedesk", "/");
  const globalView = page.getByRole("button", { name: "Global view" });
  await expect.element(globalView).toBeVisible();

  const toggle = page.getByRole("button", { name: "Toggle main sidebar" }).element();
  expect(globalView.element().getBoundingClientRect().left).toBeGreaterThanOrEqual(
    toggle.getBoundingClientRect().right,
  );
});

/** The fake thread's character stays in its room 24 hours after its last activity. */
function atThreadTime() {
  vi.setSystemTime(new Date("2026-03-17T19:30:00.000Z"));
  return { [Symbol.dispose]: () => vi.useRealTimers() };
}

const openRow = () =>
  document.querySelector<HTMLElement>('[data-testid^="sidebar-row"][aria-current="page"]');

it.each([
  { mode: "codedesk" as const, path: "/" },
  { mode: "classic" as const, path: `/${ENVIRONMENT_ID}/$thread` },
])("closes the open thread from its sidebar row in $mode mode only", async ({ mode, path }) => {
  using _display = useSidebarDisplay("panel");
  await using app = await renderApp(mode, `/${ENVIRONMENT_ID}/$thread`);
  await vi.waitFor(() => expect(openRow()).not.toBeNull());

  await userEvent.click(openRow()!);

  await vi.waitFor(() =>
    expect(app.router.state.location.pathname).toBe(path.replace("$thread", app.threadId)),
  );
});

it("keeps the open thread and renames it when its sidebar row is double-clicked in CodeDesk", async () => {
  using _display = useSidebarDisplay("panel");
  await using app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  await vi.waitFor(() => expect(openRow()).not.toBeNull());

  await userEvent.dblClick(openRow()!);

  await expect.element(page.getByRole("textbox", { name: "Thread title" })).toBeVisible();
  expect(app.router.state.location.pathname).toBe(`/${ENVIRONMENT_ID}/${app.threadId}`);
});

it("closes the open thread when its character is activated again in CodeDesk", async () => {
  using _clock = atThreadTime();
  await using app = await renderApp("codedesk", `/${ENVIRONMENT_ID}/$thread`);
  const character = page.getByRole("button", { name: new RegExp(` · ${app.threadTitle} \\(`) });
  await vi.waitFor(() => expect(character.elements()).toHaveLength(1), { timeout: 5_000 });

  character.element().focus();
  await userEvent.keyboard("{Enter}");

  await vi.waitFor(() => expect(app.router.state.location.pathname).toBe("/"));
});

it("opens the Kanban board on a room's project from its wall board in CodeDesk", async () => {
  using _clock = atThreadTime();
  await using _app = await renderApp("codedesk", "/");
  const board = page.getByRole("button", { name: "Open the board of render" });
  await vi.waitFor(() => expect(board.elements()).toHaveLength(1), { timeout: 5_000 });

  board.element().focus();
  await userEvent.keyboard("{Enter}");

  const dialog = page.getByRole("dialog");
  await expect.element(dialog.getByRole("heading", { name: "Board" })).toBeVisible();
  await expect
    .element(dialog.getByRole("combobox", { name: "Project" }))
    .toHaveTextContent("render");
});
