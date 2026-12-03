import { describe, expect, it } from "@effect/vitest";

import { phaseChangeAlerts } from "./agentActivityAlerts.ts";

const NOW_MS = Date.parse("2026-09-04T12:00:00.000Z");
const FRESH = "2026-09-04T11:59:30.000Z";
const OLD = "2026-09-04T11:57:00.000Z";
const OBSERVED_SINCE_MS = Date.parse("2026-09-04T11:58:00.000Z");

describe("phaseChangeAlerts", () => {
  it.each([
    {
      case: "running thread needs approval",
      previousPhase: "running",
      phase: "waiting_for_approval",
      updatedAt: FRESH,
      alerts: true,
    },
    {
      case: "unseen thread needs input",
      previousPhase: undefined,
      phase: "waiting_for_input",
      updatedAt: FRESH,
      alerts: true,
    },
    {
      case: "thread already waiting before observation began",
      previousPhase: undefined,
      phase: "waiting_for_input",
      updatedAt: OLD,
      alerts: false,
    },
    {
      case: "same wait seen again",
      previousPhase: "waiting_for_approval",
      phase: "waiting_for_approval",
      updatedAt: FRESH,
      alerts: false,
    },
    {
      case: "approval turns into input",
      previousPhase: "waiting_for_approval",
      phase: "waiting_for_input",
      updatedAt: FRESH,
      alerts: false,
    },
    {
      case: "working thread just finished",
      previousPhase: "running",
      phase: "completed",
      updatedAt: FRESH,
      alerts: true,
    },
    {
      case: "working thread just failed",
      previousPhase: "running",
      phase: "failed",
      updatedAt: FRESH,
      alerts: true,
    },
    {
      case: "completion older than two minutes",
      previousPhase: "running",
      phase: "completed",
      updatedAt: OLD,
      alerts: false,
    },
    {
      case: "completion seen again",
      previousPhase: "completed",
      phase: "completed",
      updatedAt: FRESH,
      alerts: false,
    },
    {
      case: "failure after a completion",
      previousPhase: "completed",
      phase: "failed",
      updatedAt: FRESH,
      alerts: false,
    },
    {
      case: "thread starts working",
      previousPhase: "waiting_for_approval",
      phase: "running",
      updatedAt: FRESH,
      alerts: false,
    },
  ])("$case", ({ previousPhase, phase, updatedAt, alerts }) => {
    expect(
      phaseChangeAlerts({
        previousPhase,
        phase,
        updatedAt,
        nowMs: NOW_MS,
        observedSinceMs: OBSERVED_SINCE_MS,
      }),
    ).toBe(alerts);
  });
});
