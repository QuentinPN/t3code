import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";

import { cn } from "../../lib/utils";
import { useCodeDeskMode } from "../data/profileStore";
import { useSharedCastName } from "../data/sharedCast";

/** In CodeDesk, who handles the thread in the office; nothing in Classic or without a character. */
export function ThreadAgentName({
  threadRef,
  className,
}: {
  threadRef: ScopedThreadRef;
  className?: string;
}) {
  return useCodeDeskMode() === "codedesk" ? (
    <CastName threadKey={scopedThreadKey(threadRef)} className={className} />
  ) : null;
}

function CastName({ threadKey, className }: { threadKey: string; className?: string | undefined }) {
  const name = useSharedCastName(threadKey);
  if (name === null) return null;
  return (
    <span
      data-codedesk-agent-name
      className={cn(
        "max-w-[40%] shrink-0 truncate font-normal text-muted-foreground text-xs",
        className,
      )}
    >
      {name}
    </span>
  );
}
