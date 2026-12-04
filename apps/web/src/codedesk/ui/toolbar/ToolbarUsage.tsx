import type { LimitPoolWindow } from "@t3tools/shared/usageLimits";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";

import { Button } from "../../../components/ui/button";
import { UsageRings } from "../../../fork/kanban/BoardUsageRings";
import { ToolbarPill } from "./ToolbarParts";

/** The usage rings; a click opens the Usage page. */
export function ToolbarUsage({
  windows,
  now,
}: {
  readonly windows: readonly LimitPoolWindow[];
  readonly now: number;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  return (
    <ToolbarPill>
      <Button size="sm" variant="ghost" onClick={() => void navigate({ to: "/usage" })}>
        <span className="sr-only">{gt`Open usage`}</span>
        <UsageRings windows={windows} now={now} compact />
      </Button>
    </ToolbarPill>
  );
}
