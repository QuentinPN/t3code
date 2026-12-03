import { useSyncExternalStore } from "react";

/** A value chosen in the settings for this session only, never saved, that the scene follows. */
export function sessionValue<T>() {
  let value: T | null = null;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    use: () => useSyncExternalStore(subscribe, () => value),
    set: (next: T | null) => {
      if (next === value) return;
      value = next;
      for (const listener of listeners) listener();
    },
  };
}
