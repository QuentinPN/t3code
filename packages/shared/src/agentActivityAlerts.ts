import * as DateTime from "effect/DateTime";
import * as Option from "effect/Option";

const TERMINAL_NOTIFICATION_FRESHNESS_MS = 2 * 60 * 1_000;

export function isAttentionPhase(phase: string): boolean {
  return phase === "waiting_for_approval" || phase === "waiting_for_input";
}

function isTerminalPhase(phase: string | undefined): boolean {
  return phase === "completed" || phase === "failed";
}

export function isFreshTerminalNotification(updatedAt: string, nowMs: number): boolean {
  const timestamp = Option.getOrNull(DateTime.make(updatedAt));
  return (
    timestamp !== null && nowMs - timestamp.epochMilliseconds <= TERMINAL_NOTIFICATION_FRESHNESS_MS
  );
}

/**
 * Whether one thread's move to `phase` should buzz the phone: it newly needs the user, or it
 * newly finished moments ago. An unobserved thread counts as newly entering either.
 */
export function phaseChangeAlerts(input: {
  readonly previousPhase: string | undefined;
  readonly phase: string;
  readonly updatedAt: string;
  readonly nowMs: number;
  readonly observedSinceMs: number;
}): boolean {
  if (isAttentionPhase(input.phase)) {
    // An unseen wait that began before observation started is a replay, not a new request.
    return input.previousPhase === undefined
      ? Date.parse(input.updatedAt) >= input.observedSinceMs
      : !isAttentionPhase(input.previousPhase);
  }
  return (
    isTerminalPhase(input.phase) &&
    !isTerminalPhase(input.previousPhase) &&
    isFreshTerminalNotification(input.updatedAt, input.nowMs)
  );
}
