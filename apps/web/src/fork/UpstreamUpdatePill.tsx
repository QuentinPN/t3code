import { CircleArrowUpIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useEffect, useState } from "react";

import { Alert, AlertAction, AlertDescription } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { useForkExtensionEnabled } from "./extensions";
import { useStartForkUpdate } from "./forkUpdate";
import { checkUpstreamRelease, useUpstreamRelease } from "./upstreamRelease";

export function UpstreamUpdatePill() {
  const gt = useGT();
  const enabled = useForkExtensionEnabled("upstream-updates");
  const { newerTag } = useUpstreamRelease();
  const startForkUpdate = useStartForkUpdate();
  const [starting, setStarting] = useState(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- fetches the latest upstream release from GitHub, at most once per interval
  useEffect(() => {
    if (enabled) void checkUpstreamRelease();
  }, [enabled]);

  if (!enabled || newerTag === null) return null;

  return (
    <Alert variant="sidebar">
      <CircleArrowUpIcon />
      <AlertDescription>{gt`T3 Code ${{ version: newerTag }} is out, update your fork`}</AlertDescription>
      <AlertAction>
        <Button
          size="xs"
          variant="outline"
          disabled={starting}
          onClick={() => {
            setStarting(true);
            void startForkUpdate().finally(() => setStarting(false));
          }}
        >
          {gt`Update fork`}
        </Button>
      </AlertAction>
    </Alert>
  );
}
