import type { ComponentProps, ReactElement, ReactNode } from "react";

import { Button } from "../../../components/ui/button";
import { SharedTooltipTrigger } from "../../../components/ui/shared-tooltip";
import { Toggle } from "../../../components/ui/toggle-group";
import { cn } from "../../../lib/utils";

/** A pill of the toolbar: a backdrop that keeps its controls readable over the office. */
export function ToolbarPill({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      role="group"
      className={cn(
        "pointer-events-auto flex h-9 min-w-0 items-center gap-0.5 rounded-lg border bg-background/85 px-0.5 shadow-xs",
        className,
      )}
      {...props}
    />
  );
}

/** Puts the toolbar's tooltip under `render`, which carries its own accessible name. */
export function ToolbarTooltip({
  label,
  render,
  children,
  side = "bottom",
}: {
  readonly label: ReactNode;
  readonly render: ReactElement;
  readonly children?: ReactNode;
  readonly side?: "top" | "bottom";
}) {
  return (
    <SharedTooltipTrigger side={side} label={label} render={render}>
      {children}
    </SharedTooltipTrigger>
  );
}

/** An icon button: its name is its tooltip unless the tooltip says more. */
export function ToolbarButton({
  label,
  tooltip = label,
  ...props
}: { readonly label: string; readonly tooltip?: ReactNode } & ComponentProps<typeof Button>) {
  return (
    <ToolbarTooltip
      label={tooltip}
      render={<Button size="icon-sm" variant="ghost" aria-label={label} {...props} />}
    />
  );
}

/** An icon toggle: in a ToggleGroup it takes the group's look, else pass its size and variant. */
export function ToolbarToggle({
  label,
  tooltip = label,
  ...props
}: { readonly label: string; readonly tooltip?: ReactNode } & ComponentProps<typeof Toggle>) {
  return <ToolbarTooltip label={tooltip} render={<Toggle aria-label={label} {...props} />} />;
}
