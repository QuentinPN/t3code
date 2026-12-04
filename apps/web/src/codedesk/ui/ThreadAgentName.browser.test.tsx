import { createMemoryHistory } from "@tanstack/react-router";
import { DEFAULT_CODEDESK_PROFILE, DEFAULT_LOOK, type CodeDeskMode } from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "~/index.css";

import { AppRoot } from "~/AppRoot";
// The thread route loads ChatView lazily; its first transform would eat the test's timeout.
import "~/components/ChatView";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import {
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../../test/fakeEnvironment";
import { render } from "../../../test/render";
import { updateCodeDeskProfile } from "../data/profileStore";
import { assignMember } from "../model/crew";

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

vi.mock(import("~/rpc/requestLatencyState"), async (original) => ({
  ...(await original()),
  trackRpcRequestSent: () => {},
}));

const THREAD_DISPLAY_KEY = "t3code:codedesk:thread-display";

async function renderThread(mode: CodeDeskMode) {
  // The fake thread was last active at 2026-03-17T19:12:28Z; a character stays 24 hours.
  vi.setSystemTime(new Date("2026-03-17T19:30:00.000Z"));
  localStorage.setItem(THREAD_DISPLAY_KEY, JSON.stringify("panel"));
  const thread = threadWithHistory("handled-thread", 1);
  const environment = installFakeEnvironment([thread]);
  const threadKey = `${ENVIRONMENT_ID}:${thread.id}`;
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
    codedeskMode: mode,
    codedeskProfile: {
      ...DEFAULT_CODEDESK_PROFILE,
      crew: [
        { id: "ann", name: "Annabelle", look: DEFAULT_LOOK },
        { id: "bob", name: "Bartholomew", look: DEFAULT_LOOK },
      ],
      assignments: { [threadKey]: "ann" },
    },
  });
  await page.viewport(1400, 900);
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${thread.id}`] }),
  );
  await router.load();
  const screen = await render(<AppRoot router={router} />, { router: false });
  await expect.element(page.getByText(thread.title).first()).toBeVisible();
  return {
    threadKey,
    title: thread.title,
    row: () => document.querySelector(`[data-sidebar-row="${threadKey}"]`)?.textContent ?? "",
    header: () => document.querySelector("[data-chat-header]")?.textContent ?? "",
    async [Symbol.asyncDispose]() {
      await screen[Symbol.asyncDispose]();
      environment[Symbol.dispose]();
      localStorage.removeItem(THREAD_DISPLAY_KEY);
      vi.useRealTimers();
    },
  };
}

it("names the thread's character in its sidebar row and header, as the office does, in CodeDesk", async () => {
  await using app = await renderThread("codedesk");
  // The scene's keyboard button names the character before the title.
  const character = (name: string) =>
    page.getByRole("button", { name: `${name} · ${app.title} (`, exact: false });

  await expect.element(character("Annabelle")).toBeInTheDocument();
  await vi.waitFor(() => {
    expect(app.row()).toContain("Annabelle");
    expect(app.header()).toContain("Annabelle");
  });

  await updateCodeDeskProfile((profile) =>
    assignMember(profile, "bob", app.threadKey, [app.threadKey]),
  );

  await expect.element(character("Bartholomew")).toBeInTheDocument();
  await vi.waitFor(() => {
    expect(app.row()).toContain("Bartholomew");
    expect(app.header()).toContain("Bartholomew");
  });
  expect(app.row()).not.toContain("Annabelle");
  expect(app.header()).not.toContain("Annabelle");
});

it("names no one in the sidebar row or header in Classic", async () => {
  await using app = await renderThread("classic");

  await expect.element(page.getByRole("heading", { name: app.title })).toBeVisible();
  expect(app.row()).toContain(app.title);
  expect(app.row()).not.toContain("Annabelle");
  expect(app.header()).not.toContain("Annabelle");
});
