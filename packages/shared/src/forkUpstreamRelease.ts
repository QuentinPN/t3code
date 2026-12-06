import { compareSemverVersions, parseSemver } from "./semver.ts";

export const UPSTREAM_LATEST_RELEASE_URL =
  "https://api.github.com/repos/pingdotgg/t3code/releases/latest";
export const FORK_LATEST_RELEASE_URL =
  "https://api.github.com/repos/QuentinPN/t3code/releases/latest";

// A prompt for the agent, not UI copy. It names the skill file because the `.claude/skills`
// symlink is not materialized on Windows, so a slash command would not resolve there.
export const FORK_UPDATE_PROMPT =
  "Mets à jour le fork : suis la procédure de .agents/skills/fork-update/SKILL.md";

/** The tag of a GitHub "latest release" response body, or null when it has none. */
export function parseLatestReleaseTag(body: unknown): string | null {
  return typeof body === "object" &&
    body !== null &&
    "tag_name" in body &&
    typeof body.tag_name === "string"
    ? body.tag_name
    : null;
}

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
