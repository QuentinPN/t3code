import type { Look } from "@t3tools/contracts";

/** The looks a member had while the team editor is open, and which one is shown. */
export interface LookHistory {
  readonly looks: readonly [Look, ...Look[]];
  readonly index: number;
}

export const startHistory = (look: Look): LookHistory => ({ looks: [look], index: 0 });

export const currentLook = (history: LookHistory): Look =>
  history.looks[history.index] ?? history.looks[0];

/** A new look drops the ones undone after the current one. */
export function pushLook(history: LookHistory, look: Look): LookHistory {
  const [first, ...rest] = history.looks.slice(0, history.index + 1);
  return { looks: [first ?? look, ...rest, look], index: history.index + 1 };
}

export const canUndo = (history: LookHistory) => history.index > 0;
export const canRedo = (history: LookHistory) => history.index < history.looks.length - 1;

export const undoLook = (history: LookHistory): LookHistory =>
  canUndo(history) ? { ...history, index: history.index - 1 } : history;

export const redoLook = (history: LookHistory): LookHistory =>
  canRedo(history) ? { ...history, index: history.index + 1 } : history;
