import type { ScopedThreadRef } from "@t3tools/contracts";

export type HomeStatus = "working" | "needs-you" | "waiting" | "failed" | "ready";
export type HomeAsk = "approval" | "input" | "action" | "request";

/** A thread the dashboard may show: archived, settled and snoozed ones never reach it. */
export interface HomeThread {
  readonly key: string;
  readonly ref: ScopedThreadRef;
  readonly projectKey: string;
  readonly title: string;
  readonly status: HomeStatus;
  /** What a `needs-you` thread waits for, a subagent's request counting for its owner. */
  readonly ask: HomeAsk | null;
  readonly updatedAt: string;
  readonly updatedAtMs: number;
  /** The key of the thread this one works under (a subagent), or null for a listed thread. */
  readonly parentKey: string | null;
}

const NEEDS_YOU_LIMIT = 5;
const RECENT_LIMIT = 6;
const HOUR_MS = 3_600_000;

const byRecent = (a: HomeThread, b: HomeThread) => b.updatedAtMs - a.updatedAtMs;
const isListed = (thread: HomeThread) => thread.parentKey === null;

export interface NowCounter {
  readonly count: number;
  /** The most recently updated thread counted, for the click-through. */
  readonly latest: HomeThread | null;
}

export interface HomeModel {
  readonly counters: {
    readonly working: NowCounter;
    readonly needs: NowCounter;
    readonly waiting: NowCounter;
    readonly failed: NowCounter;
  };
  readonly needsYou: readonly HomeThread[];
  readonly active: ReadonlyArray<{ readonly thread: HomeThread; readonly subagents: number }>;
  readonly recent: readonly HomeThread[];
}

function counter(threads: readonly HomeThread[]): NowCounter {
  let latest: HomeThread | null = null;
  for (const thread of threads) {
    if (latest === null || thread.updatedAtMs > latest.updatedAtMs) latest = thread;
  }
  return { count: threads.length, latest };
}

/**
 * Working counts subagents too; the other counters and the lists count listed threads,
 * since a subagent's request already shows on its owner.
 */
export function buildHomeModel(threads: readonly HomeThread[]): HomeModel {
  const listed = threads.filter(isListed);
  const withStatus = (status: HomeStatus) => listed.filter((thread) => thread.status === status);

  const workingSubagents = new Map<string, number>();
  for (const thread of threads) {
    if (thread.parentKey !== null && thread.status === "working") {
      workingSubagents.set(thread.parentKey, (workingSubagents.get(thread.parentKey) ?? 0) + 1);
    }
  }

  return {
    counters: {
      working: counter(threads.filter((thread) => thread.status === "working")),
      needs: counter(withStatus("needs-you")),
      waiting: counter(withStatus("waiting")),
      failed: counter(withStatus("failed")),
    },
    needsYou: withStatus("needs-you").toSorted(byRecent).slice(0, NEEDS_YOU_LIMIT),
    active: listed
      .filter((thread) => thread.status === "working" || thread.status === "waiting")
      .toSorted(byRecent)
      .map((thread) => ({ thread, subagents: workingSubagents.get(thread.key) ?? 0 })),
    recent: listed.toSorted(byRecent).slice(0, RECENT_LIMIT),
  };
}

export interface HourlyActivity {
  /** `buckets[23]` is the current hour, `buckets[0]` 23 hours ago. */
  readonly buckets: readonly number[];
  /** Threads last updated since local midnight. */
  readonly today: number;
  readonly total: number;
}

/** Listed threads by the hour of their last update, for when no usage data answers. */
export function hourlyActivity(threads: readonly HomeThread[], nowMs: number): HourlyActivity {
  const buckets = Array.from({ length: 24 }, () => 0);
  const midnight = new Date(nowMs).setHours(0, 0, 0, 0);
  let today = 0;
  for (const thread of threads) {
    if (!isListed(thread) || thread.updatedAtMs > nowMs) continue;
    const hoursAgo = Math.floor((nowMs - thread.updatedAtMs) / HOUR_MS);
    if (hoursAgo < 24) buckets[23 - hoursAgo] = (buckets[23 - hoursAgo] ?? 0) + 1;
    if (thread.updatedAtMs >= midnight) today += 1;
  }
  return { buckets, today, total: buckets.reduce((sum, count) => sum + count, 0) };
}
