import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { isShownUnderParent } from "@t3tools/client-runtime/state/threads";

import { useSnoozeWakeClock } from "../../components/Sidebar.logic";
import { useDelegatedUnderParent, useQuietThreadShells } from "../../state/entities";
import { resolveForkThreadStatus } from "../threadStatus";
import type { HomeAsk, HomeStatus, HomeThread } from "./model";

function homeStatus(shell: EnvironmentThreadShell): Pick<HomeThread, "status" | "ask"> {
  const status = resolveForkThreadStatus(shell);
  const ask: HomeAsk | null =
    status === "approval" || status === "input" || status === "action" || status === "request"
      ? status
      : null;
  if (ask !== null) return { status: "needs-you", ask };
  const mapped: HomeStatus =
    status === "working" || status === "preparing"
      ? "working"
      : status === "waiting"
        ? "waiting"
        : status === "failed" || status === "limited"
          ? "failed"
          : "ready";
  return { status: mapped, ask: null };
}

function toHomeThread(
  shell: EnvironmentThreadShell,
  delegatedUnderParent: ReadonlySet<string>,
  now: string,
): HomeThread | null {
  if (
    shell.archivedAt !== null ||
    shell.settledOverride === "settled" ||
    effectiveSnoozed(shell, { now })
  ) {
    return null;
  }
  const ref = scopeThreadRef(shell.environmentId, shell.id);
  const key = scopedThreadKey(ref);
  const owner =
    shell.delegatedFrom != null && delegatedUnderParent.has(key)
      ? shell.delegatedFrom
      : shell.lineage.parentThreadId !== null
        ? { environmentId: shell.environmentId, threadId: shell.lineage.parentThreadId }
        : null;
  const updatedAtMs = Date.parse(shell.updatedAt);
  return {
    key,
    ref,
    projectKey: `${shell.environmentId}/${shell.projectId}`,
    title: shell.title,
    ...homeStatus(shell),
    updatedAt: shell.updatedAt,
    updatedAtMs: Number.isNaN(updatedAtMs) ? 0 : updatedAtMs,
    parentKey:
      owner !== null && isShownUnderParent(ref, shell.lineage, delegatedUnderParent)
        ? scopedThreadKey(scopeThreadRef(owner.environmentId, owner.threadId))
        : null,
  };
}

/** The live threads of every environment, held through streaming ticks like the sidebar's lists. */
export function useHomeThreads(): readonly HomeThread[] {
  const shells = useQuietThreadShells();
  const delegatedUnderParent = useDelegatedUnderParent();
  const now = new Date(useSnoozeWakeClock(shells)).toISOString();
  return shells.flatMap((shell) => toHomeThread(shell, delegatedUnderParent, now) ?? []);
}
