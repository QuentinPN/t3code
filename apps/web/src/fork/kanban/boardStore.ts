import { useSyncExternalStore } from "react";

let open = false;
let root: HTMLElement | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit() {
  for (const listener of listeners) listener();
}

export function setBoardOpen(next: boolean) {
  if (open === next) return;
  open = next;
  emit();
}

export const toggleBoard = () => setBoardOpen(!open);

/** Whether the board is on screen; re-renders its reader on open and close. */
export function useBoardOpen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
}

export function setBoardRoot(element: HTMLElement | null) {
  if (root === element) return;
  root = element;
  emit();
}

/**
 * The open board's root element, or null while closed: `position: relative`, filling the dialog,
 * and carrying `data-fork-board`. An overlay can portal into it; the board only rebuilds its
 * header and columns inside, never the root.
 * @public
 */
export function useBoardRoot(): HTMLElement | null {
  return useSyncExternalStore(
    subscribe,
    () => root,
    () => null,
  );
}
