import { compareSemverVersions, parseSemver } from "@t3tools/shared/semver";
import * as Schema from "effect/Schema";

import {
  readLocalStorageValue,
  useLocalStorage,
  writeLocalStorageValue,
} from "../hooks/useLocalStorage";
import { UPSTREAM_BASE_TAG } from "./upstreamBase";

const LATEST_RELEASE_URL = "https://api.github.com/repos/pingdotgg/t3code/releases/latest";
const STORAGE_KEY = "t3code:fork-upstream-release:v1";
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const RETRY_INTERVAL_MS = 60 * 60 * 1000;

const CachedRelease = Schema.Struct({
  checkedAt: Schema.Number,
  tag: Schema.NullOr(Schema.String),
});
type CachedRelease = typeof CachedRelease.Type;

const NEVER_CHECKED: CachedRelease = { checkedAt: 0, tag: null };

/**
 * A prerelease or build suffix on the base version, such as `0.0.5-fork.1`, means the fork is
 * based on that version, so only the numbers before it are compared.
 */
export function isNewerStableRelease(baseVersion: string, tag: string): boolean {
  const local = parseSemver(baseVersion);
  const latest = parseSemver(tag);
  if (!local || !latest || latest.prerelease.length > 0) return false;
  return (
    compareSemverVersions(
      `${latest.major}.${latest.minor}.${latest.patch}`,
      `${local.major}.${local.minor}.${local.patch}`,
    ) > 0
  );
}

/** The release to start the fork update for by itself, or null when there is none. */
export function tagToAutoStart(input: {
  readonly enabled: boolean;
  readonly autoStart: boolean;
  readonly hasProject: boolean;
  readonly newerTag: string | null;
  readonly startedTag: string | undefined;
}): string | null {
  const { enabled, autoStart, hasProject, newerTag, startedTag } = input;
  return enabled && autoStart && hasProject && newerTag !== startedTag ? newerTag : null;
}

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
  const response = await fetch(LATEST_RELEASE_URL, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!response.ok) return null;
  const body: unknown = await response.json();
  return typeof body === "object" &&
    body !== null &&
    "tag_name" in body &&
    typeof body.tag_name === "string"
    ? body.tag_name
    : null;
}
