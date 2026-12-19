import { scopedThreadKey, scopeProjectRef } from "@t3tools/client-runtime/environment";
import {
  deriveLatestContextWindowSnapshot,
  latestProviderTurnTokenUsage,
} from "@t3tools/client-runtime/state/context-window";
import { formatProviderSubagentStatus } from "@t3tools/client-runtime/state/thread-execution";
import { selectLatestSubagentsByChildThread } from "@t3tools/client-runtime/state/thread-relationships";
import {
  type EnvironmentId,
  isOrchestrationV2WorkActive,
  type ScopedThreadRef,
  type VcsStatusResult,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import type { AsyncResult } from "effect/reactivity";
import { part, plural, useGT, useMessages } from "gt-react";
import { BotIcon, CheckIcon, CopyIcon, FolderIcon, MonitorIcon } from "lucide-react";
import { useRef } from "react";

import { DiffStatLabel } from "../../components/chat/DiffStatLabel";
import {
  ANCHORED_COPY_TOAST_TIMEOUT_MS,
  showAnchoredCopyErrorToast,
} from "../../components/ui/anchoredCopyToast";
import { Button } from "../../components/ui/button";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../../components/ui/popover";
import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { useDiffPanelStore } from "../../diffPanelStore";
import { columnOf, openPullRequestChips, subagentCounts } from "../../fork/kanban/boardModel";
import {
  BranchChip,
  COLUMN_TONES,
  PullRequestChipView,
  SubagentCountText,
  threadStatusLabel,
} from "../../fork/kanban/threadChips";
import { resolveForkThreadStatus } from "../../fork/threadStatus";
import { useCopyToClipboard } from "../../hooks/useCopyToClipboard";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useFormattingLocale } from "../../i18n/I18nProvider";
import { formatContextWindowTokens } from "../../lib/contextWindow";
import { cn } from "../../lib/utils";
import { useRightPanelStore } from "../../rightPanelStore";
import {
  useProject,
  useQuietThreadProjection,
  useQuietThreadShell,
  useQuietThreadShells,
  useQuietThreadVisibleTurnItems,
} from "../../state/entities";
import { useEnvironmentIdentities, usePrimaryEnvironmentId } from "../../state/environments";
import { useEnvironmentQuerySelector } from "../../state/query";
import { vcsEnvironment } from "../../state/vcs";
import { ThreadAgentName } from "./ThreadAgentName";

/**
 * The open thread at a glance, under the CodeDesk window's bar: who handles it, its state, and
 * where it works. It reads only what the thread view already loads.
 */
export function CodeDeskThreadInfo({ threadRef }: { threadRef: ScopedThreadRef }) {
  const gt = useGT();
  const m = useMessages();
  const shell = useQuietThreadShell(threadRef);
  const project = useProject(shell ? scopeProjectRef(shell.environmentId, shell.projectId) : null);
  if (shell === null) return null;
  const pullRequests = openPullRequestChips(shell.pullRequests);
  const status = resolveForkThreadStatus(shell);
  const column = columnOf(status, pullRequests.length > 0);
  // The same folder the thread view reads its Git status from.
  const cwd = shell.worktreePath ?? project?.workspaceRoot ?? null;
  return (
    <div
      role="group"
      aria-label={gt`Thread info`}
      data-codedesk-thread-info
      className="flex shrink-0 flex-col gap-1.5 border-b border-border/60 px-3 py-2 text-xs text-muted-foreground"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <ThreadAgentName
          threadRef={threadRef}
          className="max-w-60 text-sm font-semibold text-foreground"
        />
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border border-border/60 px-2 py-0.5 font-medium",
            COLUMN_TONES[column].text,
          )}
        >
          <span aria-hidden className={cn("size-1.5 rounded-full", COLUMN_TONES[column].dot)} />
          {m(threadStatusLabel(column, status))}
        </span>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        {shell.branch ? <BranchChip branch={shell.branch} /> : null}
        {pullRequests.map((chip) => (
          <PullRequestChipView key={chip.number} chip={chip} />
        ))}
        <ContextChip threadRef={threadRef} />
        {cwd ? <ChangesChip threadRef={threadRef} cwd={cwd} /> : null}
        <MachineChip environmentId={shell.environmentId} />
        {cwd ? <PathChip path={cwd} /> : null}
        <SubagentsButton threadRef={threadRef} />
      </div>
    </div>
  );
}

function ContextChip({ threadRef }: { threadRef: ScopedThreadRef }) {
  const gt = useGT();
  const formattingLocale = useFormattingLocale();
  const projection = useQuietThreadProjection(threadRef)?.projection ?? null;
  const items = useQuietThreadVisibleTurnItems(threadRef);
  const providerThread = projection?.providerThreads.find(
    (thread) => thread.id === projection.thread.activeProviderThreadId,
  );
  const usage = deriveLatestContextWindowSnapshot(
    items,
    latestProviderTurnTokenUsage(projection?.providerTurns ?? [], projection, providerThread),
    providerThread,
  );
  if (usage === null) return null;
  const maxTokens = usage.maxTokens != null && usage.maxTokens > 0 ? usage.maxTokens : null;
  const used =
    maxTokens !== null && usage.usedPercentage !== null
      ? Math.round(Math.max(0, Math.min(100, usage.usedPercentage)))
      : null;
  const usedTokens = formatContextWindowTokens(usage.usedTokens, formattingLocale);
  const value =
    maxTokens === null
      ? usedTokens
      : `${usedTokens} / ${formatContextWindowTokens(maxTokens, formattingLocale)}`;
  const label =
    used === null ? gt`Context: ${{ usedTokens }} tokens used` : gt`Context: ${{ used }}% used`;
  return (
    <SharedTooltipTrigger
      render={
        used === null ? (
          <span className="inline-flex items-center gap-1.5" />
        ) : (
          <span
            role="meter"
            aria-label={gt`Context window`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={used}
            aria-valuetext={label}
            className="inline-flex items-center gap-1.5"
          />
        )
      }
      label={label}
    >
      {used === null ? null : (
        <span className="relative h-[3px] w-12 rounded-full bg-muted-foreground/30">
          <span
            className={cn(
              "absolute inset-y-0 left-0 rounded-full",
              used >= 90 ? "bg-error" : used >= 80 ? "bg-warning" : "bg-muted-foreground",
            )}
            style={{ width: `max(${used}%, 3px)` }}
          />
        </span>
      )}
      <span className="tabular-nums">{value}</span>
    </SharedTooltipTrigger>
  );
}

const selectWorkingTree = (result: AsyncResult.AsyncResult<VcsStatusResult, unknown>) => {
  if (result._tag !== "Success" || !result.value.isRepo) return null;
  const { insertions, deletions, files, fileCount } = result.value.workingTree;
  const count = fileCount ?? files.length;
  return count === 0 ? null : { insertions, deletions, files: count };
};

/** Uncommitted changes; opens them in the diff panel. */
function ChangesChip({ threadRef, cwd }: { threadRef: ScopedThreadRef; cwd: string }) {
  const gt = useGT();
  // The thread view holds this very status subscription, so reading it opens none.
  const changes = useEnvironmentQuerySelector(
    vcsEnvironment.status({ environmentId: threadRef.environmentId, input: { cwd } }),
    selectWorkingTree,
  );
  if (changes === null) return null;
  const files = gt`${plural(
    { count: changes.files },
    {
      one: part`${{ count: changes.files }} file`,
      other: part`${{ count: changes.files }} files`,
    },
  )}`;
  return (
    <Button
      size="micro"
      variant="ghost-muted"
      aria-label={gt`Show uncommitted changes: ${{ additions: changes.insertions }} additions, ${{ deletions: changes.deletions }} deletions in ${{ files }}`}
      onClick={() => {
        useDiffPanelStore.getState().selectGitScope(threadRef, "unstaged");
        useRightPanelStore.getState().open(threadRef, "diff");
      }}
    >
      <DiffStatLabel additions={changes.insertions} deletions={changes.deletions} layout="inline" />
      <span aria-hidden>· {files}</span>
    </Button>
  );
}

/** The environment's name, shown only when it is not the one this device runs. */
function MachineChip({ environmentId }: { environmentId: EnvironmentId }) {
  const identities = useEnvironmentIdentities();
  const primaryId = usePrimaryEnvironmentId();
  const label = identities.find((identity) => identity.environmentId === environmentId)?.label;
  if (!label || (identities.length < 2 && environmentId === primaryId)) return null;
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <MonitorIcon className="size-3.5 shrink-0" aria-hidden />
      <span className="max-w-40 truncate">{label}</span>
    </span>
  );
}

function PathChip({ path }: { path: string }) {
  const gt = useGT();
  const messages = useMessages();
  const copyButton = useRef<HTMLButtonElement>(null);
  const { copyToClipboard, isCopied } = useCopyToClipboard<void>({
    onError: (error) => showAnchoredCopyErrorToast(copyButton, error, messages),
    timeout: ANCHORED_COPY_TOAST_TIMEOUT_MS,
  });
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-0.5">
      <SharedTooltipTrigger
        render={<span className="inline-flex min-w-0 items-center gap-1" />}
        label={path}
      >
        <FolderIcon className="size-3.5 shrink-0" aria-hidden />
        {/* Right-to-left so the cut falls at the start and the folder's own name stays. */}
        <span dir="rtl" className="max-w-64 truncate text-start">
          <bdi dir="ltr">{path}</bdi>
        </span>
      </SharedTooltipTrigger>
      <SharedTooltipTrigger
        render={
          <Button
            ref={copyButton}
            size="icon-micro"
            variant="ghost-muted"
            aria-label={gt`Copy path`}
            onClick={() => copyToClipboard(path, undefined)}
          />
        }
        label={isCopied ? gt`Copied` : gt`Copy path`}
      >
        {isCopied ? <CheckIcon className="text-success" /> : <CopyIcon />}
      </SharedTooltipTrigger>
    </span>
  );
}

function SubagentsButton({ threadRef }: { threadRef: ScopedThreadRef }) {
  const gt = useGT();
  const shells = useQuietThreadShells();
  const subagents = useQuietThreadProjection(threadRef)?.projection.subagents ?? [];
  const running = subagentCounts(shells).get(scopedThreadKey(threadRef)) ?? 0;
  // A follow-up reuses its child thread, so only that thread's latest task stays.
  const latest = selectLatestSubagentsByChildThread(subagents);
  const listed = subagents
    .filter((agent) => agent.childThreadId === null || latest.get(agent.childThreadId) === agent)
    .toSorted(
      (a, b) =>
        Number(isOrchestrationV2WorkActive(b.status)) -
          Number(isOrchestrationV2WorkActive(a.status)) ||
        DateTime.toEpochMillis(b.startedAt ?? b.updatedAt) -
          DateTime.toEpochMillis(a.startedAt ?? a.updatedAt),
    );
  if (listed.length === 0) return null;
  return (
    <Popover>
      <PopoverTrigger render={<Button size="micro" variant="ghost-muted" />}>
        <BotIcon aria-hidden />
        <span className={cn(running > 0 && "text-info-foreground")}>
          <SubagentCountText count={running > 0 ? running : listed.length} />
        </span>
      </PopoverTrigger>
      <PopoverPopup side="bottom" align="start">
        <div className="w-72 max-w-full">
          <PopoverTitle>{gt`Subagents`}</PopoverTitle>
          <SubagentList subagents={listed} />
        </div>
      </PopoverPopup>
    </Popover>
  );
}

type ListedSubagent = NonNullable<
  ReturnType<typeof useQuietThreadProjection>
>["projection"]["subagents"][number];

function SubagentList({ subagents }: { subagents: ReadonlyArray<ListedSubagent> }) {
  const gt = useGT();
  const m = useMessages();
  const minute = useNowMinute();
  const now = Date.parse(`${minute}Z`);
  const iso = (value: DateTime.Utc | null) => (value === null ? null : DateTime.formatIso(value));
  return (
    <ul className="mt-2 flex max-h-72 flex-col gap-2 overflow-y-auto text-xs">
      {subagents.map((agent) => (
        <li key={agent.id} className="flex min-w-0 flex-col gap-0.5">
          <span className="flex min-w-0 items-baseline justify-between gap-2">
            <span className="min-w-0 truncate font-medium text-foreground">
              {agent.title ?? agent.remoteChild?.title ?? gt`Subagent`}
            </span>
            <span className="shrink-0 text-muted-foreground tabular-nums">
              {formatProviderSubagentStatus(
                {
                  status: agent.status,
                  startedAt: iso(agent.startedAt),
                  completedAt: iso(agent.completedAt),
                },
                // A running agent's start can fall within the minute the clock shows.
                Math.max(now, DateTime.toEpochMillis(agent.startedAt ?? agent.updatedAt)),
                m,
              )}
            </span>
          </span>
          {agent.progress || agent.prompt ? (
            <span className="line-clamp-2 text-muted-foreground">
              {agent.progress || agent.prompt}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
