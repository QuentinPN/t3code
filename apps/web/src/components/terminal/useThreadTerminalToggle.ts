import {
  AuthTerminalOperateScope,
  AuthTerminalReadScope,
  type EnvironmentId,
  type ScopedThreadRef,
} from "@t3tools/contracts";

import { focusActiveDrawerTerminal } from "../../lib/terminalFocus";
import { selectThreadRightPanelState, useRightPanelStore } from "../../rightPanelStore";
import { readEnvironmentScope } from "../../state/session";
import {
  useKnownTerminalSessions,
  useThreadRunningTerminalIds,
} from "../../state/terminalSessions";
import { selectThreadTerminalUiState, useTerminalUiStateStore } from "../../terminalUiStateStore";
import { closingTerminalIds } from "./closingTerminals";
import { useThreadTerminalActions } from "./useThreadTerminalActions";

/** Whether the user may show an environment's terminals: to read them or to operate them. */
export const canShowTerminals = (environmentId: EnvironmentId) =>
  readEnvironmentScope(environmentId, AuthTerminalReadScope) ||
  readEnvironmentScope(environmentId, AuthTerminalOperateScope);

/** The thread's terminals as the server and the right panel know them. */
export interface ThreadTerminalSources {
  readonly runningTerminalIds: ReadonlyArray<string>;
  readonly serverOrderedTerminalIds: ReadonlyArray<string>;
  readonly panelTerminalIds: ReadonlySet<string>;
}

type LaunchTerminal = ReturnType<typeof useThreadTerminalActions>["launchTerminal"];

/**
 * Shows or hides a thread's terminal drawer, as Ctrl+J does. Shown with no terminal yet, it
 * reuses one the server already runs for the thread, else launches a shell, and focuses it.
 */
export function toggleThreadTerminal(
  threadRef: ScopedThreadRef,
  sources: ThreadTerminalSources,
  launchTerminal: LaunchTerminal,
) {
  const store = useTerminalUiStateStore.getState();
  const drawer = selectThreadTerminalUiState(store.terminalUiStateByThreadKey, threadRef);
  const nextOpen = !drawer.terminalOpen;
  if (nextOpen && !canShowTerminals(threadRef.environmentId)) return;
  if (
    nextOpen &&
    readEnvironmentScope(threadRef.environmentId, AuthTerminalOperateScope) &&
    drawer.terminalIds.length === 0
  ) {
    // Server-created setup terminals exist before this client's drawer mounts.
    // Reuse them before allocating a shell from the still-empty UI state.
    // The server lists a closing terminal until its close finishes, which would end the reopen.
    const closingIds = new Set(closingTerminalIds(threadRef));
    const isReusable = (id: string) => !sources.panelTerminalIds.has(id) && !closingIds.has(id);
    const existingTerminalId =
      sources.runningTerminalIds.find(isReusable) ??
      sources.serverOrderedTerminalIds.find(isReusable);
    if (existingTerminalId !== undefined) {
      store.ensureTerminal(threadRef, existingTerminalId, { open: true, active: true });
      focusActiveDrawerTerminal(threadRef);
      return;
    }
    void launchTerminal({
      place: (terminalId) => store.ensureTerminal(threadRef, terminalId, { open: true }),
    })?.result;
    focusActiveDrawerTerminal(threadRef);
    return;
  }
  store.setTerminalOpen(threadRef, nextOpen);
  focusActiveDrawerTerminal(threadRef);
}

/** `toggleThreadTerminal` for a thread whose chat may not be open, reading its sources itself. */
export function useThreadTerminalToggle(threadRef: ScopedThreadRef | null) {
  const target = {
    environmentId: threadRef?.environmentId ?? null,
    threadId: threadRef?.threadId ?? null,
  };
  const runningTerminalIds = useThreadRunningTerminalIds(target);
  const sessions = useKnownTerminalSessions(target);
  const panelSurfaces = useRightPanelStore(
    (state) => selectThreadRightPanelState(state.byThreadKey, threadRef).surfaces,
  );
  const { launchTerminal } = useThreadTerminalActions(threadRef);
  return () => {
    if (!threadRef) return;
    const sources = {
      runningTerminalIds,
      serverOrderedTerminalIds: (sessions ?? [])
        .filter((session) => session.target.threadId === threadRef.threadId)
        .map((session) => session.target.terminalId),
      panelTerminalIds: new Set(
        panelSurfaces.flatMap((surface) =>
          surface.kind === "terminal" ? surface.terminalIds : [],
        ),
      ),
    };
    toggleThreadTerminal(threadRef, sources, launchTerminal);
  };
}
