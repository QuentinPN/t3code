import { useEffect } from "react";

import { useForkExtensionEnabled } from "./extensions";
import { checkUpstreamRelease } from "./upstreamRelease";

const RECHECK_MS = 60 * 60_000;

/** Mounted once for the whole app: checks for a new release for the notice pill. */
export function UpstreamUpdateHost() {
  const enabled = useForkExtensionEnabled("upstream-updates");

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- fetches the latest upstream release from GitHub; the app stays open for days, so it looks again every hour and the cache keeps requests to one per interval
  useEffect(() => {
    if (!enabled) return;
    void checkUpstreamRelease();
    const timer = setInterval(() => void checkUpstreamRelease(), RECHECK_MS);
    return () => clearInterval(timer);
  }, [enabled]);

  return null;
}
