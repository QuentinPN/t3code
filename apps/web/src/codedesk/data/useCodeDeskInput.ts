import {
  scopedProjectKey,
  scopedThreadKey,
  scopeProjectRef,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  buildProjectGroups,
  selectProjectGroupingSettings,
  type ProjectGroup,
} from "@t3tools/client-runtime/state/project-grouping";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import {
  hasUnseenRunFailure,
  threadRaisedHandWhileSnoozed,
} from "@t3tools/client-runtime/state/thread-settled";

import { hasUnseenCompletion } from "@t3tools/client-runtime/state/thread-status";
import { resolveThreadLastVisitedAt } from "../../components/Sidebar.logic";
import { useClientSettings } from "../../hooks/useSettings";
import { useProjects, useVisibleThreadShells } from "../../state/entities";
import { usePrimaryEnvironmentId } from "../../state/environments";
import { useUiStateStore } from "../../uiStateStore";
import type { ProjectInput } from "../model/office";
import type { ThreadInput } from "../model/presence";

const parseTime = (value: string | null | undefined): number | null => {
  if (value == null) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
};

/**
 * One room per project as the sidebar groups them (the same repo on several environments is one
 * project), keyed by its representative so a new thread from the room lands where the sidebar's would.
 */
export function codeDeskProjects(
  groups: ReadonlyArray<Pick<ProjectGroup, "label" | "representative" | "memberProjectRefs">>,
): { readonly projects: readonly ProjectInput[]; readonly roomKeyOf: ReadonlyMap<string, string> } {
  const roomKeyOf = new Map<string, string>();
  const projects = groups.map(({ label, representative, memberProjectRefs }) => {
    const key = scopedProjectKey(scopeProjectRef(representative.environmentId, representative.id));
    for (const ref of memberProjectRefs) roomKeyOf.set(scopedProjectKey(ref), key);
    return { key, label };
  });
  return { projects, roomKeyOf };
}

function toThreadInput(
  shell: EnvironmentThreadShell,
  localLastVisitedAtById: Readonly<Record<string, string>>,
  roomKeyOf: ReadonlyMap<string, string>,
): ThreadInput {
  const projectKey = scopedProjectKey(scopeProjectRef(shell.environmentId, shell.projectId));
  const key = scopedThreadKey(scopeThreadRef(shell.environmentId, shell.id));
  const visited = {
    ...shell,
    lastVisitedAt: resolveThreadLastVisitedAt(shell.lastVisitedAt, localLastVisitedAtById[key]),
  };
  return {
    key,
    projectKey: roomKeyOf.get(projectKey) ?? projectKey,
    title: shell.title,
    working: isThreadWorking(shell),
    pendingApproval: shell.hasPendingApprovals,
    pendingUserInput: shell.hasPendingUserInput,
    failedUnseen: hasUnseenRunFailure(visited),
    finishedUnseen: hasUnseenCompletion(visited),
    archived: shell.archivedAt !== null || shell.deletedAt !== null,
    settled: shell.settledOverride === "settled",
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
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const groupingSettings = useClientSettings(selectProjectGroupingSettings);
  const threadShells = useVisibleThreadShells();
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const { projects, roomKeyOf } = codeDeskProjects(
    buildProjectGroups({
      projects: projectShells,
      settings: groupingSettings,
      preferredEnvironmentId: primaryEnvironmentId,
    }),
  );
  const threads = threadShells.map((shell) =>
    toThreadInput(shell, localLastVisitedAtById, roomKeyOf),
  );
  return { projects, threads };
}
