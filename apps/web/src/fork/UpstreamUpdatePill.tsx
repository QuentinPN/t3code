import { CircleArrowUpIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useState } from "react";

import { Alert, AlertAction, AlertDescription } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { useForkExtensionEnabled } from "./extensions";
import { useForkUpdateProject, useStartForkUpdate } from "./forkUpdate";
import { UPSTREAM_PRODUCT_NAME } from "@t3tools/shared/rebrand";
import { useUpstreamRelease } from "./upstreamRelease";

export function UpstreamUpdatePill() {
  const gt = useGT();
  const enabled = useForkExtensionEnabled("upstream-updates");
  const { newerTag } = useUpstreamRelease();
  const hasProject = useForkUpdateProject() !== undefined;
  const startForkUpdate = useStartForkUpdate();
  const [starting, setStarting] = useState(false);

  if (!enabled || newerTag === null) return null;

  return (
    <Alert variant="sidebar">
      <CircleArrowUpIcon />
      <AlertDescription>
        {hasProject
          ? gt`${{ upstream: UPSTREAM_PRODUCT_NAME }} ${{ version: newerTag }} is out, update your fork`
          : gt`${{ upstream: UPSTREAM_PRODUCT_NAME }} ${{ version: newerTag }} is out, choose a project to update your fork`}
      </AlertDescription>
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
