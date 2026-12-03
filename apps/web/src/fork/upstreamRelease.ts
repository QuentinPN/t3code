import {
  isNewerStableRelease,
  parseLatestReleaseTag,
  UPSTREAM_LATEST_RELEASE_URL,
} from "@t3tools/shared/forkUpstreamRelease";
import * as Schema from "effect/Schema";

import {
  readLocalStorageValue,
  useLocalStorage,
  writeLocalStorageValue,
} from "../hooks/useLocalStorage";
import { UPSTREAM_BASE_TAG } from "./upstreamBase";

const STORAGE_KEY = "t3code:fork-upstream-release:v1";
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const RETRY_INTERVAL_MS = 60 * 60 * 1000;

const CachedRelease = Schema.Struct({
  checkedAt: Schema.Number,
  tag: Schema.NullOr(Schema.String),
});
type CachedRelease = typeof CachedRelease.Type;

const NEVER_CHECKED: CachedRelease = { checkedAt: 0, tag: null };

export function useUpstreamRelease() {
  const [cached] = useLocalStorage(STORAGE_KEY, NEVER_CHECKED, CachedRelease);
  return {
    ...cached,
    newerTag:
      cached.tag !== null && isNewerStableRelease(UPSTREAM_BASE_TAG, cached.tag)
        ? cached.tag
        : null,
  };
}

let inFlight: Promise<void> | null = null;

/** Skips while the last attempt is fresh unless forced. Errors are ignored. */
export function checkUpstreamRelease({ force = false } = {}): Promise<void> {
  const cached = readLocalStorageValue(STORAGE_KEY, NEVER_CHECKED, CachedRelease);
  if (!force && Date.now() - cached.checkedAt < CHECK_INTERVAL_MS) {
    return Promise.resolve();
  }
  const record = (tag: string | null, interval: number) =>
    writeLocalStorageValue(
      STORAGE_KEY,
      // A failed check keeps the cached tag and backdates the attempt so it retries sooner.
      { checkedAt: Date.now() - (CHECK_INTERVAL_MS - interval), tag: tag ?? cached.tag },
      NEVER_CHECKED,
      CachedRelease,
    );
  inFlight ??= fetchLatestTag()
    .then((tag) => record(tag, tag === null ? RETRY_INTERVAL_MS : CHECK_INTERVAL_MS))
    .catch(() => record(null, RETRY_INTERVAL_MS))
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

async function fetchLatestTag(): Promise<string | null> {
  const response = await fetch(UPSTREAM_LATEST_RELEASE_URL, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!response.ok) return null;
  return parseLatestReleaseTag(await response.json());
}
