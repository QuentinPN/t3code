import { useAtomValue } from "@effect/atom-react";
import {
  collectLimitAccounts,
  collectLimitPools,
  displayLimitWindows,
} from "@t3tools/shared/usageLimits";
import { useGT } from "gt-react";

import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";

import { cn } from "~/lib/utils";
import { environmentPresentations } from "../../state/presentation";
import { usageLevel, type UsageLevel } from "./boardModel";

const RESET_FORMAT = {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
} as const;

const LEVEL_CLASS: Record<UsageLevel, string> = {
  calm: "stroke-success",
  rising: "stroke-warning",
  high: "stroke-destructive",
};

/**
 * One small ring per usage window with the percent spent in the middle. Nothing without limits.
 * Compact, the window names show in the tooltips only.
 */
export function BoardUsageRings({
  now,
  compact = false,
}: {
  readonly now: number;
  readonly compact?: boolean;
}) {
  const gt = useGT();
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const windows = collectLimitPools(collectLimitAccounts(presentations), now).flatMap(
    displayLimitWindows,
  );
  if (windows.length === 0) return null;
  return (
    <div
      className={cn(
        "flex min-w-0 items-center",
        compact ? "gap-1.5 px-1" : "flex-1 justify-center gap-3.5",
      )}
    >
      {windows.map((window) => {
        const used = Math.round(window.usedPercent);
        const resetsAt = window.resets[0]?.at;
        const label = window.label;
        const title =
          resetsAt === undefined
            ? gt`${{ label }}: ${{ used }}% used`
            : gt`${{ label }}: ${{ used }}% used · resets ${{ time: new Date(resetsAt).toLocaleString(undefined, RESET_FORMAT) }}`;
        return (
          <SharedTooltipTrigger
            key={`${window.kind}:${window.id}`}
            render={
              <span
                className="inline-flex min-w-0 items-center gap-1.5"
                {...(compact ? { role: "img", "aria-label": title } : {})}
              />
            }
            label={title}
          >
            <span className="relative grid size-7 flex-none place-items-center">
              <svg viewBox="0 0 36 36" aria-hidden fill="none" className="size-full -rotate-90">
                <circle
                  cx="18"
                  cy="18"
                  r="15.5"
                  pathLength="100"
                  strokeWidth="3.5"
                  className="stroke-muted-foreground/25"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="15.5"
                  pathLength="100"
                  strokeWidth="3.5"
                  strokeLinecap={used > 0 ? "round" : "butt"}
                  strokeDasharray={`${used} 100`}
                  className={cn(LEVEL_CLASS[usageLevel(used)], "transition-[stroke-dasharray]")}
                />
              </svg>
              <span className="absolute text-3xs leading-none font-bold tabular-nums">{used}</span>
            </span>
            {compact ? null : (
              <span className="max-w-24 truncate text-xs text-muted-foreground">{label}</span>
            )}
          </SharedTooltipTrigger>
        );
      })}
    </div>
  );
}
