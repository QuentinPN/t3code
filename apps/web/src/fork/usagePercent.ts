import { msg } from "gt-react";

export function shownUsagePercent(leftPercent: number, showSpent: boolean): number;
export function shownUsagePercent(leftPercent: number | null, showSpent: boolean): number | null;
export function shownUsagePercent(leftPercent: number | null, showSpent: boolean) {
  return leftPercent !== null && showSpent ? 100 - leftPercent : leftPercent;
}

export const usedText = (used: number) => msg`${{ used }}% used`;

export const usedWindowSummary = (
  label: string,
  used: number,
  timeLeft: number | null,
  resetsIn: string | null,
) => {
  if (timeLeft === null) {
    return resetsIn
      ? msg`${{ label }}: ${{ used }}% used, ${{ resetsIn }}`
      : msg`${{ label }}: ${{ used }}% used`;
  }
  return resetsIn
    ? msg`${{ label }}: ${{ used }}% used, ${{ timeLeft }}% of the window left, ${{ resetsIn }}`
    : msg`${{ label }}: ${{ used }}% used, ${{ timeLeft }}% of the window left`;
};

export const usedWindowTooltip = (used: number, timeLeft: number | null) =>
  timeLeft === null
    ? msg`${{ used }}% used`
    : msg`${{ used }}% used · ${{ timeLeft }}% of the window left`;

export const usedLimitTooltip = (label: string, left: number, used: number, accounts = 1) =>
  accounts > 1
    ? msg`${{ label }}: ${{ left }}% left / ${{ used }}% used across ${{ accounts }} accounts`
    : msg`${{ label }}: ${{ left }}% left / ${{ used }}% used`;
