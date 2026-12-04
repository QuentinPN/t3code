// Fork only: writes fork-release notes in the shape of upstream's release notes, without a
// model: `feat` commits become highlight bullets, everything lands in the full changelog.
//
// usage: node fork-release-notes.cjs <version> <upstream tag> <previous release tag|""> [head] <display version>
// Prints Markdown. Run from a checkout with full history and tags.
const { execFileSync } = require("node:child_process");

const UPSTREAM_REPOSITORY = "pingdotgg/t3code";
const HIGHLIGHT_SKIPPED_SCOPES = new Set(["ci", "fork", "docs", "test", "deps"]);
const ATTRIBUTION =
  "Cod3Desk is an unofficial fork based on the T3 Code source code. It is not affiliated with or endorsed by T3 Tools.";
const CONVENTIONAL = /^(\w+)(?:\(([^)]*)\))?!?:\s*(.+)$/;

function parseSubject(subject) {
  const match = CONVENTIONAL.exec(subject);
  if (!match) return { type: null, scope: null, description: subject };
  return { type: match[1].toLowerCase(), scope: match[2] ?? null, description: match[3] };
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function highlightLabel(scope) {
  if (scope === null || scope.length === 0) return "General";
  return scope
    .split(",")
    .map((part) => capitalize(part.trim()))
    .join(", ");
}

/** @param {{ version: string, displayVersion: string, repository: string, upstreamTag: string, previousUpstreamTag: string | null, previousTag: string | null, tag: string, commits: ReadonlyArray<{ sha: string, subject: string }> }} input */
function render(input) {
  const { commits, repository } = input;
  const parsed = commits.map((commit) => ({ ...commit, ...parseSubject(commit.subject) }));
  const highlights = parsed.filter(
    (commit) =>
      commit.type === "feat" &&
      !(commit.scope ?? "")
        .split(",")
        .some((part) => HIGHLIGHT_SKIPPED_SCOPES.has(part.trim().toLowerCase())),
  );
  const upstreamLink = (tag) =>
    `[${tag}](https://github.com/${UPSTREAM_REPOSITORY}/releases/tag/${tag})`;
  const lines = [];
  const changes = commits.length === 1 ? "1 change" : `${commits.length} changes`;
  lines.push(
    `**Cod3Desk ${input.displayVersion}** · ${changes} on T3 Code ${upstreamLink(input.upstreamTag)}`,
    "",
    ATTRIBUTION,
  );
  if (input.previousUpstreamTag !== null && input.previousUpstreamTag !== input.upstreamTag) {
    lines.push(
      "",
      `Updated from upstream ${input.previousUpstreamTag} to ${input.upstreamTag}. See ${upstreamLink(input.upstreamTag)} for everything new upstream.`,
    );
  }
  if (highlights.length > 0) {
    lines.push("");
    for (const commit of highlights) {
      lines.push(`- **${highlightLabel(commit.scope)}.** ${capitalize(commit.description)}`);
    }
  }
  const rest = commits.length - highlights.length;
  if (rest > 0 && highlights.length > 0) {
    lines.push(
      "",
      `### Plus ${rest === 1 ? "1 more fix or improvement" : `${rest} more fixes and improvements`}.`,
    );
  }
  if (commits.length > 0) {
    lines.push("", "<details>", "<summary>Full changelog</summary>", "", "## What's Changed", "");
    for (const commit of commits) {
      const short = commit.sha.slice(0, 7);
      lines.push(
        `- ${commit.subject} in [\`${short}\`](https://github.com/${repository}/commit/${commit.sha})`,
      );
    }
    lines.push("", "</details>");
  } else {
    lines.push("", "No fork changes since the previous release.");
  }
  if (input.previousTag) {
    lines.push(
      "",
      `**Full Changelog**: https://github.com/${repository}/compare/${input.previousTag}...${input.tag}`,
    );
  }
  return `${lines.join("\n")}\n`;
}

function upstreamTagOf(forkTag) {
  const match = /^(v\d+\.\d+\.\d+)-fork\.\d+$/.exec(forkTag);
  return match ? match[1] : null;
}

/**
 * The fork rebases onto each upstream release, so the previous release may not be an
 * ancestor. `--cherry-pick` drops commits whose patch the previous release already had,
 * and `^<upstream tag>` drops upstream's own commits.
 */
function forkCommits(previousTag, upstreamTag, head) {
  const range = previousTag
    ? ["--cherry-pick", "--right-only", `${previousTag}...${head}`]
    : [head];
  const output = execFileSync(
    "git",
    ["log", "--no-merges", "--format=%H%x09%s", ...range, `^${upstreamTag}`],
    { encoding: "utf8" },
  );
  return output
    .split("\n")
    .filter((line) => line.length > 0)
    .map((line) => {
      const tab = line.indexOf("\t");
      return { sha: line.slice(0, tab), subject: line.slice(tab + 1) };
    });
}

if (require.main === module) {
  const [version, upstreamTag, previousTag = "", head = "HEAD", displayVersion] =
    process.argv.slice(2);
  if (!version || !upstreamTag || !displayVersion) {
    throw new Error(
      "usage: fork-release-notes.cjs <version> <upstream tag> <previous release tag|''> [head] <display version>",
    );
  }
  const repository = process.env.GITHUB_REPOSITORY ?? "QuentinPN/t3code";
  process.stdout.write(
    render({
      version,
      displayVersion,
      repository,
      upstreamTag,
      previousUpstreamTag: previousTag ? upstreamTagOf(previousTag) : null,
      previousTag: previousTag || null,
      tag: `v${version}`,
      commits: forkCommits(previousTag || null, upstreamTag, head),
    }),
  );
}

module.exports = { render, parseSubject, upstreamTagOf };
