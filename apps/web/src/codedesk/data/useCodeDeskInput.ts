import {
  scopedProjectKey,
  scopedThreadKey,
  scopeProjectRef,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import {
  hasUnseenRunFailure,
  threadRaisedHandWhileSnoozed,
} from "@t3tools/client-runtime/state/thread-settled";

import { hasUnseenCompletion, resolveThreadLastVisitedAt } from "../../components/Sidebar.logic";
import { useProjects, useVisibleThreadShells } from "../../state/entities";
import { useUiStateStore } from "../../uiStateStore";
import type { ProjectInput } from "../model/office";
import type { ThreadInput } from "../model/presence";

const parseTime = (value: string | null | undefined): number | null => {
  if (value == null) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
};

function toThreadInput(
  shell: EnvironmentThreadShell,
  localLastVisitedAtById: Readonly<Record<string, string>>,
): ThreadInput {
  const key = scopedThreadKey(scopeThreadRef(shell.environmentId, shell.id));
  const visited = {
    ...shell,
    lastVisitedAt: resolveThreadLastVisitedAt(shell.lastVisitedAt, localLastVisitedAtById[key]),
  };
  return {
    key,
    projectKey: scopedProjectKey(scopeProjectRef(shell.environmentId, shell.projectId)),
    title: shell.title,
    working: isThreadWorking(shell),
    pendingApproval: shell.hasPendingApprovals,
    pendingUserInput: shell.hasPendingUserInput,
    failedUnseen: hasUnseenRunFailure(visited),
    finishedUnseen: hasUnseenCompletion(visited),
    archived: shell.archivedAt !== null || shell.deletedAt !== null,
    snoozedUntil: threadRaisedHandWhileSnoozed(shell) ? null : parseTime(shell.snoozedUntil),
    lastActivityAt: parseTime(shell.updatedAt) ?? 0,
  };
}

/** The only reader of T3 state for the CodeDesk scene: one subscription per list, no message text. */
export function useCodeDeskInput(): {
  readonly projects: readonly ProjectInput[];
  readonly threads: readonly ThreadInput[];
} {
  const projectShells = useProjects();
  const threadShells = useVisibleThreadShells();
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const projects = projectShells.map((project) => ({
    key: scopedProjectKey(scopeProjectRef(project.environmentId, project.id)),
    label: project.title,
  }));
  const threads = threadShells.map((shell) => toThreadInput(shell, localLastVisitedAtById));
  return { projects, threads };
}
