import type { ThreadListV2Status } from "./threadListV2";

/** Idle rows step back so Working leads; rows that want the user stay at full strength. */
export function shouldRecedeThreadRow(input: {
  readonly idle: boolean;
  readonly status: ThreadListV2Status;
  readonly selected: boolean;
  /** Unseen completion or just woke from snooze. */
  readonly fresh: boolean;
}): boolean {
  return input.idle && !input.selected && !input.fresh && input.status === "ready";
}
