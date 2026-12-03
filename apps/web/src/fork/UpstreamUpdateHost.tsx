import { useEffect } from "react";

import {
  claimUpstreamAutoStart,
  useForkExtensionEnabled,
  useUpstreamUpdatesConfig,
} from "./extensions";
import { useForkUpdateProject, useStartForkUpdate } from "./forkUpdate";
import { checkUpstreamRelease, tagToAutoStart, useUpstreamRelease } from "./upstreamRelease";

const RECHECK_MS = 60 * 60_000;

/** Mounted once for the whole app: checks for a new release and starts the update on its own. */
export function UpstreamUpdateHost() {
  const enabled = useForkExtensionEnabled("upstream-updates");
  const { newerTag } = useUpstreamRelease();
  const { autoStart = true, startedTag } = useUpstreamUpdatesConfig();
  const hasProject = useForkUpdateProject() !== undefined;
  const startForkUpdate = useStartForkUpdate();

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- fetches the latest upstream release from GitHub; the app stays open for days, so it looks again every hour and the cache keeps requests to one per interval
  useEffect(() => {
    if (!enabled) return;
    void checkUpstreamRelease();
    const timer = setInterval(() => void checkUpstreamRelease(), RECHECK_MS);
    return () => clearInterval(timer);
  }, [enabled]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- starts a thread, an external side effect, once per release and client: the claim is read from storage, so a remount or another window cannot repeat it
  useEffect(() => {
    const tag = tagToAutoStart({ enabled, autoStart, hasProject, newerTag, startedTag });
    if (tag !== null && claimUpstreamAutoStart(tag)) void startForkUpdate();
  }, [enabled, autoStart, hasProject, newerTag, startedTag, startForkUpdate]);

  return null;
}
