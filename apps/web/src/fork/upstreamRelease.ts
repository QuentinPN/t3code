import {
  FORK_LATEST_RELEASE_URL,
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

const STORAGE_KEY = "t3code:fork-upstream-release:v2";
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const RETRY_INTERVAL_MS = 60 * 60 * 1000;

const CachedRelease = Schema.Struct({
  checkedAt: Schema.Number,
  tag: Schema.NullOr(Schema.String),
  forkTag: Schema.NullOr(Schema.String),
});
type CachedRelease = typeof CachedRelease.Type;

const NEVER_CHECKED: CachedRelease = { checkedAt: 0, tag: null, forkTag: null };

export function useUpstreamRelease() {
  const [cached] = useLocalStorage(STORAGE_KEY, NEVER_CHECKED, CachedRelease);
  return {
    ...cached,
    newerTag:
      // The fork's latest release may already be on this tag while this build is older: the app's
      // own updater covers that, so the notice only asks for a fork update that is still missing.
      cached.tag !== null &&
      isNewerStableRelease(UPSTREAM_BASE_TAG, cached.tag) &&
      (cached.forkTag === null || isNewerStableRelease(cached.forkTag, cached.tag))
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
  const record = (tag: string | null, forkTag: string | null) =>
    writeLocalStorageValue(
      STORAGE_KEY,
      // A failed check keeps the cached tags and backdates the attempt so it retries sooner.
      {
        checkedAt:
          Date.now() -
          (tag === null || forkTag === null ? CHECK_INTERVAL_MS - RETRY_INTERVAL_MS : 0),
        tag: tag ?? cached.tag,
        forkTag: forkTag ?? cached.forkTag,
      },
      NEVER_CHECKED,
      CachedRelease,
    );
  inFlight ??= Promise.all([
    fetchLatestTag(UPSTREAM_LATEST_RELEASE_URL).catch(() => null),
    fetchLatestTag(FORK_LATEST_RELEASE_URL).catch(() => null),
  ])
    .then(([tag, forkTag]) => record(tag, forkTag))
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

async function fetchLatestTag(url: string): Promise<string | null> {
  const response = await fetch(url, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!response.ok) return null;
  return parseLatestReleaseTag(await response.json());
}
