import { useSyncExternalStore } from "react";

// A page that floats the thread list in a window of its own offers that window's body here.
// While one is offered, AppSidebarLayout renders the list into it instead of docking it.
let host: HTMLElement | null = null;
const listeners = new Set<() => void>();

const notify = () => {
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Ref callback for the element that hosts the thread list. */
export function hostFloatingSidebar(element: HTMLElement | null): (() => void) | undefined {
  if (!element) return undefined;
  host = element;
  notify();
  return () => {
    if (host !== element) return;
    host = null;
    notify();
  };
}

export function useFloatingSidebarHost(): HTMLElement | null {
  return useSyncExternalStore(
    subscribe,
    () => host,
    () => null,
  );
}
