import { useSyncExternalStore } from "react";

import type { CastEntry } from "../model/crew";

// The scene resolves the cast; the thread list and the thread header, outside its tree, read the
// very same one here. Empty while no scene is mounted, so they then name no one.
const NO_CAST: ReadonlyMap<string, CastEntry> = new Map();
let shared = NO_CAST;
const listeners = new Set<() => void>();

const sameNames = (a: ReadonlyMap<string, CastEntry>, b: ReadonlyMap<string, CastEntry>) =>
  a.size === b.size && [...a].every(([key, entry]) => b.get(key)?.name === entry.name);

/** Shares the scene's cast; listeners hear of it only when a name changed. */
export function shareCast(cast: ReadonlyMap<string, CastEntry>): void {
  const changed = !sameNames(shared, cast);
  shared = cast;
  if (changed) for (const listener of listeners) listener();
}

export const unshareCast = () => shareCast(NO_CAST);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The name of the thread's character in the office, or null when it has none. */
export function useSharedCastName(threadKey: string): string | null {
  return useSyncExternalStore(subscribe, () => shared.get(threadKey)?.name ?? null);
}
