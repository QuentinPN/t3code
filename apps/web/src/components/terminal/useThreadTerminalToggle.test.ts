import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { beforeEach, expect, it, vi } from "vite-plus/test";

import { selectThreadTerminalUiState, useTerminalUiStateStore } from "../../terminalUiStateStore";
import { toggleThreadTerminal } from "./useThreadTerminalToggle";

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- fork test written before this rule; it stubs one module boundary.
vi.mock("../../state/session", async (original) => ({
  ...(await original<typeof import("../../state/session")>()),
  readEnvironmentScope: () => true,
}));

const THREAD = scopeThreadRef(EnvironmentId.make("env"), ThreadId.make("thread"));
const drawer = () =>
  selectThreadTerminalUiState(
    useTerminalUiStateStore.getState().terminalUiStateByThreadKey,
    THREAD,
  );
const NONE = {
  runningTerminalIds: [],
  serverOrderedTerminalIds: [],
  panelTerminalIds: new Set<string>(),
};

beforeEach(() => {
  useTerminalUiStateStore.setState({ terminalUiStateByThreadKey: {} });
});

// Ctrl+J in the chat and a click on the user's desk in CodeDesk both toggle through this.
it("shows the setup terminal the server already runs instead of launching a shell", () => {
  const launchTerminal = vi.fn(() => null);

  toggleThreadTerminal(THREAD, { ...NONE, serverOrderedTerminalIds: ["setup"] }, launchTerminal);

  expect(drawer()).toMatchObject({ terminalOpen: true, activeTerminalId: "setup" });
  expect(launchTerminal).not.toHaveBeenCalled();
});

it("launches a shell in the drawer when the thread has no terminal to show", () => {
  const launchTerminal = vi.fn(({ place }: { place: (terminalId: string) => void }) => {
    place("shell");
    return { terminalId: "shell", result: Promise.resolve() };
  });

  toggleThreadTerminal(THREAD, NONE, launchTerminal as never);

  expect(drawer()).toMatchObject({ terminalOpen: true, terminalIds: ["shell"] });
});
