import type { LimitPoolWindow } from "@t3tools/shared/usageLimits";
import { expect, it, vi } from "vite-plus/test";

import "~/index.css";

import { render } from "../../../../test/render";
import { ToolbarUsage } from "./ToolbarUsage";

function usageWindow(paceRemainingPercent: number | null): LimitPoolWindow {
  return {
    id: "session",
    kind: "session",
    label: "5-hour",
    members: [],
    columns: [],
    remainingPercent: 60,
    usedPercent: 40,
    pace: paceRemainingPercent === null ? null : "under",
    paceRemainingPercent,
    resets: [],
  };
}

it("opens the Usage page from the rings", async () => {
  await using screen = await render(<ToolbarUsage windows={[usageWindow(null)]} now={0} />);

  await screen.getByRole("button", { name: /^Open usage/ }).click();

  await vi.waitFor(() => expect(screen.router?.state.location.pathname).toBe("/usage"));
});

it.each([
  { case: "a window with a reset clock", pace: 50, ticks: 1 },
  { case: "a window without one", pace: null, ticks: 0 },
])("marks even pace on the ring of $case", async ({ pace, ticks }) => {
  await using screen = await render(<ToolbarUsage windows={[usageWindow(pace)]} now={0} />);
  await expect
    .element(screen.getByRole("img", { name: /^5-hour: 40% used · 60% left/ }))
    .toBeVisible();

  expect(screen.container.querySelectorAll("[data-pace-tick]")).toHaveLength(ticks);
});
