export type CharacterState =
  | "working"
  | "permission"
  | "question"
  | "error"
  | "finished"
  | "idle"
  | "sleeping"
  | "resting";

/** A thread as the scene needs it. Keys carry the environment so environments never collide. */
export interface ThreadInput {
  /** "environmentId:threadId" */
  readonly key: string;
  /** "environmentId:projectId" */
  readonly projectKey: string;
  readonly title: string;
  readonly working: boolean;
  readonly pendingApproval: boolean;
  readonly pendingUserInput: boolean;
  /** Its last run failed and the user has not looked since. */
  readonly failedUnseen: boolean;
  /** Its last run finished and the user has not looked since. */
  readonly finishedUnseen: boolean;
  readonly archived: boolean;
  /** In the sidebar's Settled section. */
  readonly settled: boolean;
  /** Epoch ms; null when not snoozed or when it raised its hand during the snooze. */
  readonly snoozedUntil: number | null;
  /** Epoch ms of its last change. */
  readonly lastActivityAt: number;
}

const HOUR_MS = 3_600_000;
export const SLEEPING_AFTER_MS = 2 * HOUR_MS;
export const GONE_AFTER_MS = 24 * HOUR_MS;

/** How a thread shows in the scene, or null when it does not. */
export function characterStateOf(thread: ThreadInput, now: number): CharacterState | null {
  if (thread.archived) return null;
  if (thread.snoozedUntil !== null && thread.snoozedUntil > now) return "resting";
  if (thread.settled) return null;
  if (thread.pendingApproval) return "permission";
  if (thread.pendingUserInput) return "question";
  if (thread.working) return "working";
  if (thread.failedUnseen) return "error";
  if (thread.finishedUnseen) return "finished";
  const idleFor = now - thread.lastActivityAt;
  if (idleFor > GONE_AFTER_MS) return null;
  return idleFor > SLEEPING_AFTER_MS ? "sleeping" : "idle";
}
