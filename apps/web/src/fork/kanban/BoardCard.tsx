import { formatWorkingDurationLabel } from "@t3tools/client-runtime/state/models";
import { GitBranchIcon, CpuIcon, FolderGit2Icon, FolderIcon } from "lucide-react";
import { msg, part, plural, useGT, useMessages } from "gt-react";

import { PullRequestGlyph } from "../../components/pullRequest/pullRequestIcons";
import type { SidebarThreadStatus } from "../../components/Sidebar.logic";
import { ProjectFavicon } from "../../components/ProjectFavicon";
import { Badge } from "../../components/ui/badge";
import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import { formatRelativeTimeLabel } from "../../timestampFormat";
import { cn } from "~/lib/utils";
import type { BoardCard as Card, BoardColumnId, PullRequestChip } from "./boardModel";

const STATUS_LABELS: Record<SidebarThreadStatus, string> = {
  connecting: msg("Connecting"),
  reconnecting: msg("Reconnecting"),
  offline: msg("Offline"),
  approval: msg("Needs approval"),
  input: msg("Needs input"),
  request: msg("Guest request"),
  preparing: msg("Preparing"),
  working: msg("Working"),
  waiting: msg("Waiting"),
  failed: msg("Failed"),
  limited: msg("Usage limit"),
  ready: msg("Ready"),
};

/** The status text and the dot of a column share its tone. */
export const COLUMN_TONES: Record<BoardColumnId, { dot: string; text: string }> = {
  "needs-you": { dot: "bg-warning", text: "text-warning-foreground" },
  working: { dot: "bg-info", text: "text-info-foreground" },
  review: { dot: "bg-violet-500", text: "text-violet-600 dark:text-violet-300/90" },
  ready: { dot: "bg-success", text: "text-success-foreground" },
  failed: { dot: "bg-destructive", text: "text-destructive-foreground" },
};

function PullRequest({ chip }: { readonly chip: PullRequestChip }) {
  const gt = useGT();
  const hasDiff = chip.additions !== null || chip.deletions !== null;
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5">
      <PullRequestGlyph.pullRequest className="size-3.5 shrink-0" aria-hidden />
      <span>#{chip.number}</span>
      {chip.draft ? (
        <SharedTooltipTrigger
          render={<Badge size="sm" variant="secondary" />}
          label={gt`Draft pull request`}
        >
          {gt`draft`}
        </SharedTooltipTrigger>
      ) : null}
      {chip.checks === "passing" ? (
        <SharedTooltipTrigger
          render={<Badge size="sm" variant="success" />}
          label={gt`Checks passing`}
        >
          {gt`CI ✓`}
        </SharedTooltipTrigger>
      ) : null}
      {chip.checks === "failing" ? (
        <SharedTooltipTrigger
          render={<Badge size="sm" variant="error" />}
          label={gt`Checks failing`}
        >
          {gt`CI ✗`}
        </SharedTooltipTrigger>
      ) : null}
      {chip.checks === "pending" ? (
        <SharedTooltipTrigger
          render={<Badge size="sm" variant="warning" />}
          label={gt`Checks pending`}
        >
          {gt`CI …`}
        </SharedTooltipTrigger>
      ) : null}
      {chip.conflicts ? (
        <SharedTooltipTrigger
          render={<Badge size="sm" variant="error" />}
          label={gt`Merge conflicts with the base branch`}
        >
          {gt`conflicts`}
        </SharedTooltipTrigger>
      ) : null}
      {chip.behind ? (
        <SharedTooltipTrigger
          render={<Badge size="sm" variant="warning" />}
          label={gt`Needs a rebase on the base branch`}
        >
          {gt`behind`}
        </SharedTooltipTrigger>
      ) : null}
      {chip.review === "approved" ? (
        <SharedTooltipTrigger
          render={<Badge size="sm" variant="success" />}
          label={gt`Review approved`}
        >
          {gt`approved`}
        </SharedTooltipTrigger>
      ) : null}
      {chip.review === "changes-requested" ? (
        <SharedTooltipTrigger
          render={<Badge size="sm" variant="error" />}
          label={gt`Changes requested`}
        >
          {gt`changes requested`}
        </SharedTooltipTrigger>
      ) : null}
      {hasDiff ? (
        <SharedTooltipTrigger
          render={<span className="inline-flex gap-1 text-xs" />}
          disabled={chip.changedFiles === null}
          label={
            chip.changedFiles === null
              ? null
              : gt`${plural(
                  { count: chip.changedFiles },
                  {
                    one: part`${{ count: chip.changedFiles }} file changed`,
                    other: part`${{ count: chip.changedFiles }} files changed`,
                  },
                )}`
          }
        >
          {chip.additions === null ? null : (
            <span className="text-success-foreground">+{chip.additions}</span>
          )}
          {chip.deletions === null ? null : (
            <span className="text-destructive-foreground">−{chip.deletions}</span>
          )}
        </SharedTooltipTrigger>
      ) : null}
    </span>
  );
}

function ProjectGlyph({ group }: { readonly group: SidebarProjectSnapshot | undefined }) {
  return group ? (
    <ProjectFavicon
      project={group}
      fallbackProjects={groupIconFallbacks(group.memberProjects, group)}
      className="size-3.5 shrink-0"
    />
  ) : (
    <FolderIcon className="size-3.5 shrink-0" aria-hidden />
  );
}

/** The project header above a group of cards in a grouped column. */
export function BoardGroupHeader({
  name,
  group,
}: {
  readonly name: string | null;
  readonly group: SidebarProjectSnapshot | undefined;
}) {
  const gt = useGT();
  return (
    <h3 className="mx-1 mt-1.5 flex flex-none items-center gap-1.5 text-xs font-semibold text-muted-foreground first:mt-0">
      <ProjectGlyph group={group} />
      <span className="truncate">{name ?? gt`No project`}</span>
    </h3>
  );
}

export function BoardCardView({
  card,
  group,
  showProject,
  now,
  onOpen,
}: {
  readonly card: Card;
  /** The card's project, drawn on the card when the column is not already grouped by project. */
  readonly group: SidebarProjectSnapshot | undefined;
  readonly showProject: boolean;
  readonly now: number;
  readonly onOpen: (card: Card) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const statusLabel = m(card.column === "review" ? msg("In review") : STATUS_LABELS[card.status]);
  const duration = (since: number) => formatWorkingDurationLabel(Math.max(0, now - since), m);
  const statusText =
    card.waitingSince === null ? statusLabel : `${statusLabel} · ${duration(card.waitingSince)}`;
  const timeText =
    card.since !== null
      ? card.column === "needs-you"
        ? gt`waiting ${{ duration: duration(card.since) }}`
        : gt`running ${{ duration: duration(card.since) }}`
      : formatRelativeTimeLabel(new Date(card.updatedAt).toISOString(), now, m);
  const hasMeta =
    (showProject && card.project !== null) ||
    card.branch !== null ||
    card.worktreePath !== null ||
    card.model !== null ||
    card.pullRequests.length > 0 ||
    card.subagents > 0;
  return (
    <button
      type="button"
      onClick={() => onOpen(card)}
      // Offscreen cards in a long column skip layout and paint.
      className="flex flex-none cursor-pointer flex-col gap-2 rounded-lg border bg-card p-2.5 text-left text-card-foreground [contain-intrinsic-size:auto_5.5rem] [content-visibility:auto] hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      <span className="line-clamp-2 text-sm leading-snug font-medium">
        {card.unread ? (
          <SharedTooltipTrigger
            render={
              <span
                role="img"
                aria-label={gt`Unread`}
                className="me-1.5 mb-px inline-block size-1.5 rounded-full bg-success-foreground align-middle"
              />
            }
            label={gt`Unread`}
          />
        ) : null}
        {card.title || gt`Untitled thread`}
      </span>
      {hasMeta ? (
        <span className="flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
          {showProject && card.project !== null ? (
            <SharedTooltipTrigger
              render={<span className="inline-flex min-w-0 items-center gap-1 text-foreground" />}
              label={card.project.name}
            >
              <ProjectGlyph group={group} />
              <span className="max-w-44 truncate">{card.project.name}</span>
            </SharedTooltipTrigger>
          ) : null}
          {card.branch ? (
            <SharedTooltipTrigger
              render={<span className="inline-flex min-w-0 items-center gap-1" />}
              label={card.branch}
            >
              <GitBranchIcon className="size-3.5 shrink-0" aria-hidden />
              <span className="max-w-44 truncate">{card.branch}</span>
            </SharedTooltipTrigger>
          ) : null}
          {card.worktreePath ? (
            <SharedTooltipTrigger
              render={<span className="inline-flex items-center" />}
              label={gt`Own worktree: ${{ path: card.worktreePath }}`}
            >
              <FolderGit2Icon className="size-3.5" aria-hidden />
            </SharedTooltipTrigger>
          ) : null}
          {card.model ? (
            <SharedTooltipTrigger
              render={<span className="inline-flex min-w-0 items-center gap-1 text-2xs" />}
              label={card.model}
            >
              <CpuIcon className="size-3.5 shrink-0" aria-hidden />
              <span className="max-w-44 truncate">{card.model}</span>
            </SharedTooltipTrigger>
          ) : null}
          {card.pullRequests.map((chip) => (
            <PullRequest key={chip.number} chip={chip} />
          ))}
          {card.subagents > 0 ? (
            <span className="text-info-foreground">
              {gt`${plural(
                { count: card.subagents },
                {
                  one: part`${{ count: card.subagents }} subagent`,
                  other: part`${{ count: card.subagents }} subagents`,
                },
              )}`}
            </span>
          ) : null}
        </span>
      ) : null}
      <span className="flex justify-between gap-2 text-xs">
        <span className={cn("font-medium", COLUMN_TONES[card.column].text)}>{statusText}</span>
        <span className="text-muted-foreground">{timeText}</span>
      </span>
    </button>
  );
}
