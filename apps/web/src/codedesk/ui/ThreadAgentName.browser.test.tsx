import { createMemoryHistory } from "@tanstack/react-router";
import {
  DEFAULT_CODEDESK_PROFILE,
  DEFAULT_LOOK,
  NodeId,
  ProviderDriverKind,
  ProviderInstanceId,
  ProviderThreadId,
  WS_METHODS,
  type CodeDeskMode,
  type OrchestrationV2ProviderThread,
} from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Stream from "effect/Stream";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";

import { AppRoot } from "~/AppRoot";
// The thread route loads ChatView lazily; its first transform would eat the test's timeout.
import "~/components/ChatView";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import { appAtomRegistry } from "~/rpc/atomRegistry";
import { vcsEnvironment } from "~/state/vcs";
import {
  answerRpc,
  emitThreadEvent,
  ENVIRONMENT_ID,
  type FakeThread,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../../test/fakeEnvironment";
import { render } from "../../../test/render";
import { updateCodeDeskProfile } from "../data/profileStore";
import { assignMember } from "../model/crew";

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

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- fork test written before this rule; it stubs one module boundary.
vi.mock(import("~/rpc/requestLatencyState"), async (original) => ({
  ...(await original()),
  trackRpcRequestSent: () => {},
}));

const THREAD_DISPLAY_KEY = "t3code:codedesk:thread-display";

async function renderThread(
  mode: CodeDeskMode,
  thread: FakeThread = threadWithHistory("handled-thread", 1),
) {
  // The fake thread was last active at 2026-03-17T19:12:28Z; a character stays 24 hours.
  vi.setSystemTime(new Date("2026-03-17T19:30:00.000Z"));
  localStorage.setItem(THREAD_DISPLAY_KEY, JSON.stringify("panel"));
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
    threadId: thread.id,
    row: () => document.querySelector(`[data-sidebar-row="${threadKey}"]`)?.textContent ?? "",
    header: () => document.querySelector("[data-chat-header]")?.textContent ?? "",
    info: () => document.querySelector("[data-codedesk-thread-info]")?.textContent ?? "",
    async [Symbol.asyncDispose]() {
      await screen[Symbol.asyncDispose]();
      environment[Symbol.dispose]();
      localStorage.removeItem(THREAD_DISPLAY_KEY);
      vi.useRealTimers();
    },
  };
}

it("names the thread's character in its sidebar row and thread info, as the office does, in CodeDesk", async () => {
  await using app = await renderThread("codedesk");
  // The scene's keyboard button names the character before the title.
  const character = (name: string) =>
    page.getByRole("button", { name: `${name} · ${app.title} (`, exact: false });

  await expect.element(character("Annabelle")).toBeInTheDocument();
  await vi.waitFor(() => {
    expect(app.row()).toContain("Annabelle");
    expect(app.info()).toContain("Annabelle");
  });
  // The thread info names the character above the title, so the header does not repeat it.
  expect(app.header()).not.toContain("Annabelle");

  await updateCodeDeskProfile((profile) =>
    assignMember(profile, "bob", app.threadKey, [app.threadKey]),
  );

  await expect.element(character("Bartholomew")).toBeInTheDocument();
  await vi.waitFor(() => {
    expect(app.row()).toContain("Bartholomew");
    expect(app.info()).toContain("Bartholomew");
  });
  expect(app.row()).not.toContain("Annabelle");
  expect(app.info()).not.toContain("Annabelle");
});

const AT = DateTime.makeUnsafe("2026-03-17T19:12:28.000Z");

/** A thread whose agent has filled 243k of a 1M-token context. */
function threadWithContext(): FakeThread {
  const thread = threadWithHistory("info-thread", 1);
  const providerThread: OrchestrationV2ProviderThread = {
    id: ProviderThreadId.make("provider-thread-info"),
    driver: ProviderDriverKind.make("codex"),
    providerInstanceId: ProviderInstanceId.make("codex"),
    providerSessionId: null,
    appThreadId: thread.id,
    ownerNodeId: null,
    nativeThreadRef: null,
    nativeConversationHeadRef: null,
    status: "idle",
    firstRunOrdinal: 1,
    lastRunOrdinal: 1,
    handoffIds: [],
    forkedFrom: null,
    pendingBackgroundTasks: [],
    contextUsage: { usedTokens: 243_000, maxTokens: 1_000_000 },
    nativeMetadata: null,
    goal: null,
    createdAt: AT,
    updatedAt: AT,
  };
  return { ...thread, providerThreads: [providerThread] };
}

it("shows the open thread's agent, status, branch, context and uncommitted changes in CodeDesk", async () => {
  using _status = answerRpc(WS_METHODS.subscribeVcsStatus, () =>
    Stream.concat(
      Stream.make({
        _tag: "snapshot" as const,
        local: {
          isRepo: true,
          hasPrimaryRemote: false,
          isDefaultRef: true,
          refName: "main",
          hasWorkingTreeChanges: true,
          workingTree: {
            files: [
              { path: "a.ts", insertions: 100, deletions: 20 },
              { path: "b.ts", insertions: 20, deletions: 7 },
              { path: "c.ts", insertions: 1, deletions: 0 },
            ],
            insertions: 121,
            deletions: 27,
          },
        },
        remote: null,
      }),
      Stream.never,
    ),
  );
  await using _app = await renderThread("codedesk", threadWithContext());
  // An earlier test's thread view opened this status subscription; reopen it on this answer.
  appAtomRegistry.refresh(
    vcsEnvironment.status({ environmentId: ENVIRONMENT_ID, input: { cwd: "/workspace/render" } }),
  );
  const info = page.getByRole("group", { name: "Thread info" });

  await expect.element(info.getByText("Annabelle")).toBeVisible();
  await expect.element(info.getByText("Ready")).toBeVisible();
  await expect.element(info.getByText("main")).toBeVisible();
  await expect.element(info.getByText("243k / 1m")).toBeVisible();
  await expect
    .element(info.getByRole("button", { name: /121 additions, 27 deletions in 3 files/ }))
    .toBeVisible();
});

it("lists the thread's subagents with their task and state in CodeDesk", async () => {
  await using app = await renderThread("codedesk");
  const info = page.getByRole("group", { name: "Thread info" });
  await expect.element(info).toBeVisible();

  await emitThreadEvent(app.threadId, {
    type: "subagent.updated",
    payload: {
      id: NodeId.make("lint-agent"),
      threadId: app.threadId,
      runId: null,
      parentNodeId: NodeId.make("root"),
      origin: "provider_native",
      createdBy: "agent",
      driver: ProviderDriverKind.make("codex"),
      providerInstanceId: ProviderInstanceId.make("codex"),
      providerThreadId: null,
      childThreadId: null,
      nativeTaskRef: null,
      prompt: "Run the linter on the docs folder",
      title: "Docs linter",
      model: null,
      status: "running",
      result: null,
      startedAt: AT,
      completedAt: null,
      updatedAt: AT,
    },
  });
  await userEvent.click(info.getByRole("button", { name: "1 subagent" }));

  const popup = page.getByRole("dialog", { name: "Subagents" });
  await expect.element(popup.getByText("Docs linter")).toBeVisible();
  await expect.element(popup.getByText("Run the linter on the docs folder")).toBeVisible();
  await expect.element(popup.getByText(/^Working/)).toBeVisible();
});

it("names no one in the sidebar row or header in Classic", async () => {
  await using app = await renderThread("classic");

  await expect.element(page.getByRole("heading", { name: app.title })).toBeVisible();
  expect(app.row()).toContain(app.title);
  expect(app.row()).not.toContain("Annabelle");
  expect(app.header()).not.toContain("Annabelle");
  expect(document.querySelector("[data-codedesk-thread-info]")).toBeNull();
});
