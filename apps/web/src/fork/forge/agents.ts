import type { HomeStatus, HomeThread } from "../homeWidgets/model";

export const MAX_DWARVES = 6;

/** What a dwarf does: hammer while its agent works or waits, ask while the agent needs you. */
export type DwarfState = "work" | "ask";

export interface ForgeAgent {
  readonly key: string;
  readonly title: string;
  readonly state: DwarfState;
  /** A listed thread rather than a subagent. */
  readonly main: boolean;
  readonly projectKey: string;
}

const stateOf = (status: HomeStatus): DwarfState | null =>
  status === "working" || status === "waiting" ? "work" : status === "needs-you" ? "ask" : null;

function agentsOf(threads: readonly HomeThread[], keep: (thread: HomeThread) => boolean) {
  const agents: ForgeAgent[] = [];
  for (const thread of threads) {
    const state = stateOf(thread.status);
    if (state === null || !keep(thread)) continue;
    agents.push({
      key: thread.key,
      title: thread.title,
      state,
      main: thread.parentKey === null,
      projectKey: thread.projectKey,
    });
  }
  return agents.toSorted((a, b) => Number(b.main) - Number(a.main));
}

/** The open thread and its subagents that have something going on, the thread first. */
export const threadAgents = (threads: readonly HomeThread[], openKey: string | null) =>
  openKey === null
    ? []
    : agentsOf(threads, (thread) => thread.key === openKey || thread.parentKey === openKey);

/** Every agent with something going on, listed threads before subagents. */
export const boardAgents = (threads: readonly HomeThread[]) => agentsOf(threads, () => true);

/**
 * Keeps each item on the slot it had; newcomers take the lowest free one. Beyond the cap, items
 * are only counted. Dwarves get anvils by thread; on the board, projects get tunics by key.
 */
export function assignSlots<T>(
  previous: ReadonlyMap<string, number>,
  items: readonly T[],
  cap: number,
  keyOf: (item: T) => string,
) {
  const slots = new Map<string, number>();
  const taken = new Set<number>();
  for (const item of items) {
    const slot = previous.get(keyOf(item));
    if (slot !== undefined && slot < cap && !taken.has(slot)) {
      slots.set(keyOf(item), slot);
      taken.add(slot);
    }
  }
  let free = 0;
  for (const item of items) {
    if (slots.has(keyOf(item))) continue;
    while (taken.has(free)) free++;
    if (free >= cap) break;
    slots.set(keyOf(item), free);
    taken.add(free);
  }
  const shown = items.flatMap((item) => {
    const slot = slots.get(keyOf(item));
    return slot === undefined ? [] : [{ item, slot }];
  });
  return { slots, shown, extra: items.length - shown.length };
}
