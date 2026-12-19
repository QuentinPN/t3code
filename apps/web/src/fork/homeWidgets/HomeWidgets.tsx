import { useNavigate } from "@tanstack/react-router";
import { formatDayShort, formatTokens, formatUsd } from "@t3tools/shared/usageFormat";
import { msg, part, plural, useGT, useLocale, useMessages } from "gt-react";
import type { ReactNode } from "react";

import { RelativeTime } from "~/components/RelativeTime";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Toggle, ToggleGroup } from "~/components/ui/toggle-group";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { useNowMinute } from "~/hooks/useNowMinute";
import { cn } from "~/lib/utils";
import { useProjects } from "~/state/entities";
import { buildThreadRouteParams } from "~/threadRoutes";
import { useForkExtensionEnabled } from "../extensions";
import {
  HOME_WIDGET_RANGE_LABELS,
  HOME_WIDGET_RANGES,
  HOME_WIDGET_TITLES,
  saveHomeWidgetsSettings,
  useHomeWidgetsSettings,
  type HomeWidgetId,
  type HomeWidgetRange,
} from "./config";
import {
  buildHomeModel,
  hourlyActivity,
  type HomeAsk,
  type HomeModel,
  type HomeStatus,
  type HomeThread,
} from "./model";
import { useHomeThreads } from "./useHomeThreads";
import { useHomeUsage, type HomeUsage } from "./useHomeUsage";

const USAGE_WIDGETS: readonly HomeWidgetId[] = ["activity", "cost"];

const STATUS_LABELS: Record<HomeStatus, string> = {
  working: msg("Working"),
  "needs-you": msg("Needs you"),
  waiting: msg("Waiting"),
  failed: msg("Failed"),
  ready: msg("Ready"),
};

const STATUS_DOTS: Record<HomeStatus, string> = {
  working: "bg-info",
  "needs-you": "bg-warning",
  waiting: "bg-muted-foreground",
  failed: "bg-destructive",
  ready: "bg-success",
};

const COUNTER_TONES = {
  working: "text-info-foreground",
  needs: "text-warning-foreground",
  waiting: "text-muted-foreground",
  failed: "text-destructive-foreground",
} as const;

const ASK_LABELS: Record<HomeAsk, string> = {
  approval: msg("Approval"),
  input: msg("Question"),
  action: msg("Needs you"),
  request: msg("Request"),
};

/** A dashboard of the live threads and usage under the home composer. */
export function HomeWidgets() {
  return useForkExtensionEnabled("home-widgets") ? <Dashboard /> : null;
}

function Dashboard() {
  const gt = useGT();
  const settings = useHomeWidgetsSettings();
  const shown = settings.order.filter((id) => !settings.off.includes(id));
  if (shown.length === 0) return null;
  const showsUsage = shown.some((id) => USAGE_WIDGETS.includes(id));

  return (
    // The composer overlay ignores pointer events, so this region takes its own. It scrolls
    // within the room left under the composer, and leaves short windows to the composer.
    <section
      aria-label={gt`Dashboard`}
      data-fork-home-widgets=""
      className="pointer-events-auto mx-auto min-h-0 w-full max-w-4xl grow basis-0 overflow-y-auto px-3 pb-4 [@media(max-height:34rem)]:hidden"
    >
      <div className="mb-2 flex items-center justify-end gap-2">
        {showsUsage && !settings.collapsed ? (
          <ToggleGroup
            aria-label={gt`Usage range`}
            variant="segmented"
            value={[settings.range]}
            onValueChange={(next) => {
              const range = HOME_WIDGET_RANGES.find((value) => value === next[0]);
              if (range) saveHomeWidgetsSettings(settings, { range });
            }}
          >
            <RangeToggles />
          </ToggleGroup>
        ) : null}
        <Button
          size="xs"
          variant="ghost-muted"
          aria-expanded={!settings.collapsed}
          onClick={() => saveHomeWidgetsSettings(settings, { collapsed: !settings.collapsed })}
        >
          {settings.collapsed ? gt`Show widgets` : gt`Hide widgets`}
        </Button>
      </div>
      {settings.collapsed ? null : <Cards ids={shown} range={settings.range} />}
    </section>
  );
}

function RangeToggles() {
  const m = useMessages();
  return HOME_WIDGET_RANGES.map((range) => (
    <Toggle key={range} value={range}>
      {m(HOME_WIDGET_RANGE_LABELS[range])}
    </Toggle>
  ));
}

function Cards({
  ids,
  range,
}: {
  readonly ids: readonly HomeWidgetId[];
  readonly range: HomeWidgetRange;
}) {
  const threads = useHomeThreads();
  const model = buildHomeModel(threads);
  const grid = (usage: HomeUsage | null) => (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(17.5rem,1fr))] gap-3">
      {ids.map((id) => (
        <WidgetCard key={id} id={id} range={range}>
          {id === "now" ? (
            <NowCard model={model} />
          ) : id === "needs" ? (
            <NeedsCard threads={model.needsYou} />
          ) : id === "active" ? (
            <ActiveCard active={model.active} />
          ) : id === "recent" ? (
            <RecentCard threads={model.recent} />
          ) : id === "activity" ? (
            <ActivityCard range={range} usage={usage} threads={threads} />
          ) : (
            <CostCard range={range} usage={usage} />
          )}
        </WidgetCard>
      ))}
    </div>
  );
  return ids.some((id) => USAGE_WIDGETS.includes(id)) ? (
    <WithUsage range={range}>{grid}</WithUsage>
  ) : (
    grid(null)
  );
}

// Only mounted while a usage card shows, so nothing is requested otherwise.
function WithUsage({
  range,
  children,
}: {
  readonly range: HomeWidgetRange;
  readonly children: (usage: HomeUsage) => ReactNode;
}) {
  return children(useHomeUsage(range));
}

function WidgetCard({
  id,
  range,
  children,
}: {
  readonly id: HomeWidgetId;
  readonly range: HomeWidgetRange;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const m = useMessages();
  const title = m(HOME_WIDGET_TITLES[id]);
  return (
    <section className="min-w-0 rounded-xl border bg-card p-3.5 text-card-foreground">
      <h2 className="mb-2.5 text-xs font-medium text-muted-foreground">
        {USAGE_WIDGETS.includes(id) ? gt`${{ title }} (${{ range }})` : title}
      </h2>
      {children}
    </section>
  );
}

function Empty({ children }: { readonly children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

function Meta({ children }: { readonly children: ReactNode }) {
  return <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{children}</span>;
}

function StatusDot({ status }: { readonly status: HomeStatus }) {
  const m = useMessages();
  return (
    <span
      role="img"
      aria-label={m(STATUS_LABELS[status])}
      className={cn("size-2 shrink-0 rounded-full", STATUS_DOTS[status])}
    />
  );
}

function ThreadRow({
  thread,
  children,
}: {
  readonly thread: HomeThread;
  readonly children: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <li>
      <button
        type="button"
        className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        onClick={() =>
          void navigate({
            to: "/$environmentId/$threadId",
            params: buildThreadRouteParams(thread.ref),
          })
        }
      >
        {children}
      </button>
    </li>
  );
}

function ThreadTitle({ thread }: { readonly thread: HomeThread }) {
  const gt = useGT();
  return <span className="min-w-0 flex-1 truncate">{thread.title || gt`Untitled thread`}</span>;
}

function ThreadAge({ thread }: { readonly thread: HomeThread }) {
  return (
    <Meta>
      <RelativeTime timestamp={thread.updatedAt} />
    </Meta>
  );
}

function NowCard({ model }: { readonly model: HomeModel }) {
  const gt = useGT();
  const navigate = useNavigate();
  const counters: ReadonlyArray<readonly [keyof HomeModel["counters"], string]> = [
    ["working", gt`Working`],
    ["needs", gt`Needs you`],
    ["waiting", gt`Waiting`],
    ["failed", gt`Failed`],
  ];
  return (
    <div className="grid grid-cols-2 gap-2">
      {counters.map(([key, label]) => {
        const { count, latest } = model.counters[key];
        return (
          <button
            key={key}
            type="button"
            disabled={latest === null}
            className="flex cursor-pointer flex-col gap-0.5 rounded-lg border px-2.5 py-2 text-left outline-none not-disabled:hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-default disabled:opacity-64"
            onClick={() => {
              if (latest) {
                void navigate({
                  to: "/$environmentId/$threadId",
                  params: buildThreadRouteParams(latest.ref),
                });
              }
            }}
          >
            <strong className={cn("text-2xl leading-none tabular-nums", COUNTER_TONES[key])}>
              {count}
            </strong>
            <span className="text-xs text-muted-foreground">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

function NeedsCard({ threads }: { readonly threads: readonly HomeThread[] }) {
  const gt = useGT();
  const m = useMessages();
  if (threads.length === 0) return <Empty>{gt`Nothing waiting on you`}</Empty>;
  return (
    <ul className="flex flex-col gap-0.5">
      {threads.map((thread) => (
        <ThreadRow key={thread.key} thread={thread}>
          <ThreadTitle thread={thread} />
          {thread.ask ? (
            <Badge variant="warning" size="sm">
              {m(ASK_LABELS[thread.ask])}
            </Badge>
          ) : null}
          <ThreadAge thread={thread} />
        </ThreadRow>
      ))}
    </ul>
  );
}

function ActiveCard({ active }: { readonly active: HomeModel["active"] }) {
  const gt = useGT();
  if (active.length === 0) return <Empty>{gt`No agent is running`}</Empty>;
  return (
    <ul className="flex flex-col gap-0.5">
      {active.map(({ thread, subagents }) => (
        <ThreadRow key={thread.key} thread={thread}>
          <StatusDot status={thread.status} />
          <ThreadTitle thread={thread} />
          {subagents > 0 ? (
            <Meta>
              {gt`${plural(
                { count: subagents },
                {
                  one: part`+${{ count: subagents }} subagent`,
                  other: part`+${{ count: subagents }} subagents`,
                },
              )}`}
            </Meta>
          ) : null}
          <Meta>{thread.status === "working" ? gt`Working` : gt`Waiting`}</Meta>
        </ThreadRow>
      ))}
    </ul>
  );
}

function RecentCard({ threads }: { readonly threads: readonly HomeThread[] }) {
  const gt = useGT();
  const projects = useProjects();
  if (threads.length === 0) return <Empty>{gt`No threads yet`}</Empty>;
  return (
    <ul className="flex flex-col gap-0.5">
      {threads.map((thread) => (
        <ThreadRow key={thread.key} thread={thread}>
          <StatusDot status={thread.status} />
          <ThreadTitle thread={thread} />
          <Meta>
            {
              projects.find(
                (project) => `${project.environmentId}/${project.id}` === thread.projectKey,
              )?.title
            }
          </Meta>
          <ThreadAge thread={thread} />
        </ThreadRow>
      ))}
    </ul>
  );
}

function BarChart({
  values,
  tips,
  summary,
}: {
  readonly values: readonly number[];
  readonly tips: readonly string[];
  readonly summary: string;
}) {
  const max = Math.max(1, ...values);
  const slot = 240 / values.length;
  const width = Math.max(1, slot * 0.8);
  return (
    <svg
      viewBox="0 0 240 56"
      preserveAspectRatio="none"
      role="img"
      aria-label={summary}
      className="mb-1.5 block h-16 w-full"
    >
      <title>{summary}</title>
      {values.map((value, index) => {
        const height = value ? Math.max(3, (value / max) * 52) : 1.5;
        return (
          <rect
            // oxlint-disable-next-line react/no-array-index-key -- a fixed run of bars, never reordered
            key={index}
            x={index * slot + (slot - width) / 2}
            y={54 - height}
            width={width}
            height={height}
            rx={Math.min(1.5, width / 2)}
            className={value ? "fill-primary" : "fill-foreground/15"}
          >
            <title>{tips[index]}</title>
          </rect>
        );
      })}
    </svg>
  );
}

function ActivityCard({
  range,
  usage,
  threads,
}: {
  readonly range: HomeWidgetRange;
  readonly usage: HomeUsage | null;
  readonly threads: readonly HomeThread[];
}) {
  const gt = useGT();
  const locale = useLocale();
  if (usage?.state !== "ready") {
    return <ThreadActivity loading={usage?.state === "loading"} threads={threads} />;
  }
  const tokens = formatTokens(usage.series.reduce((sum, point) => sum + point.tokens, 0));
  const summary =
    range === "24h"
      ? gt`${{ tokens }} tokens processed in the last 24 hours`
      : range === "7d"
        ? gt`${{ tokens }} tokens processed in the last 7 days`
        : range === "30d"
          ? gt`${{ tokens }} tokens processed in the last 30 days`
          : gt`${{ tokens }} tokens processed in the last 90 days`;
  return (
    <div>
      <BarChart
        values={usage.series.map((point) => point.tokens)}
        tips={usage.series.map((point) => {
          const amount = formatTokens(point.tokens);
          if (point.kind === "day") {
            return gt`${{ day: formatDayShort(point.day, locale) }}: ${{ amount }} tokens`;
          }
          return point.hoursAgo === 0
            ? gt`This hour: ${{ amount }} tokens`
            : gt`${{ hours: point.hoursAgo }}h ago: ${{ amount }} tokens`;
        })}
        summary={summary}
      />
      <p className="text-xs text-muted-foreground">{summary}</p>
    </div>
  );
}

// Without usage data: threads updated per hour. The minute clock is read only here.
function ThreadActivity({
  loading,
  threads,
}: {
  readonly loading: boolean;
  readonly threads: readonly HomeThread[];
}) {
  const gt = useGT();
  const nowMs = Date.parse(`${useNowMinute()}:00Z`);
  const { buckets, today, total } = hourlyActivity(threads, nowMs);
  const summary = gt`${plural(
    { count: total },
    {
      one: part`${{ count: total }} thread updated in the last 24 hours, ${{ today }} touched today`,
      other: part`${{ count: total }} threads updated in the last 24 hours, ${{ today }} touched today`,
    },
  )}`;
  return (
    <div>
      <BarChart
        values={buckets}
        tips={buckets.map((count, index) =>
          index === buckets.length - 1
            ? gt`This hour: ${{ count }}`
            : gt`${{ hours: buckets.length - 1 - index }}h ago: ${{ count }}`,
        )}
        summary={summary}
      />
      <p className="text-xs text-muted-foreground">
        {loading
          ? gt`Loading usage: threads updated per hour instead, ${{ today }} touched today`
          : gt`Usage unavailable: threads updated per hour instead, ${{ today }} touched today`}
      </p>
    </div>
  );
}

function CostCard({
  range,
  usage,
}: {
  readonly range: HomeWidgetRange;
  readonly usage: HomeUsage | null;
}) {
  const gt = useGT();
  const locale = useLocale();
  if (usage?.state !== "ready") {
    return (
      <Empty>
        {usage?.state === "loading"
          ? gt`Loading usage…`
          : gt`Usage unavailable: T3 did not answer the usage request.`}
      </Empty>
    );
  }
  const { figures } = usage;
  const facts = [
    figures.sessions === null
      ? null
      : gt`${plural(
          { count: figures.sessions },
          {
            one: part`${{ count: figures.sessions }} session`,
            other: part`${{ count: figures.sessions }} sessions`,
          },
        )}`,
    gt`${{ tokens: formatTokens(figures.tokens) }} tokens processed`,
    gt`${{ saved: formatUsd(figures.savingsUsd, locale) }} saved by caching`,
  ].filter((fact) => fact !== null);
  return (
    <div>
      <p className="mb-1 flex items-baseline gap-2">
        <strong className="text-2xl leading-none tabular-nums">
          {formatUsd(figures.costUsd, locale)}
        </strong>
        <span className="text-xs text-muted-foreground">{gt`API estimate`}</span>
      </p>
      <p className="text-xs text-muted-foreground">{facts.join(" · ")}</p>
      {figures.models.length > 0 ? (
        <ul className="mt-2.5 flex flex-col">
          {figures.models.map((model) => {
            const percent = Math.round(model.share * 100);
            return (
              <li
                key={`${model.provider} ${model.model}`}
                className="flex items-center gap-2 py-0.5 text-sm"
              >
                <Tooltip>
                  <TooltipTrigger render={<span className="min-w-0 flex-1 truncate" />}>
                    {model.model}
                  </TooltipTrigger>
                  <TooltipPopup side="top">{`${model.model} (${model.provider})`}</TooltipPopup>
                </Tooltip>
                <span
                  aria-hidden
                  className="h-1 w-12 shrink-0 overflow-hidden rounded-xs bg-foreground/12"
                >
                  <span className="block h-full bg-primary" style={{ width: `${percent}%` }} />
                </span>
                <span className="w-18 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                  {formatUsd(model.costUsd, locale)}
                </span>
                <span className="w-10 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                  {percent}%
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>
          {range === "24h"
            ? gt`No usage in the last 24 hours`
            : range === "7d"
              ? gt`No usage in the last 7 days`
              : range === "30d"
                ? gt`No usage in the last 30 days`
                : gt`No usage in the last 90 days`}
        </Empty>
      )}
    </div>
  );
}
