const assert = require("node:assert/strict");
const test = require("node:test");

const { render, upstreamTagOf } = require("./fork-release-notes.cjs");

const base = {
  version: "0.1.13-fork.10",
  displayVersion: "1.0.0",
  repository: "QuentinPN/t3code",
  upstreamTag: "v0.1.13",
  previousUpstreamTag: "v0.1.13",
  previousTag: "v0.1.13-fork.9",
  tag: "v0.1.13-fork.10",
};

test("feat commits lead as highlights; ci and fork scopes stay in the changelog", () => {
  const notes = render({
    ...base,
    commits: [
      { sha: "a".repeat(40), subject: "feat(mobile): working threads lead the list" },
      { sha: "b".repeat(40), subject: "feat(fork): a fork-only tweak" },
      { sha: "c".repeat(40), subject: "fix(server): a fix" },
    ],
  });
  assert.match(
    notes,
    /^\*\*Cod3Desk 1\.0\.0\*\* · 3 changes on T3 Code \[v0\.1\.13\]\(.*\)\n\nCod3Desk is an unofficial fork/,
  );
  assert.match(notes, /^- \*\*Mobile\.\*\* Working threads lead the list$/m);
  assert.doesNotMatch(notes, /\*\*Fork\.\*\*/);
  assert.match(notes, /### Plus 2 more fixes and improvements\./);
  assert.match(notes, /- fix\(server\): a fix in \[`ccccccc`\]/);
  assert.match(notes, /compare\/v0\.1\.13-fork\.9\.\.\.v0\.1\.13-fork\.10/);
});

test("an upstream update points to upstream's release", () => {
  const notes = render({
    ...base,
    upstreamTag: "v0.1.14",
    previousUpstreamTag: "v0.1.13",
    commits: [],
  });
  assert.match(notes, /Updated from upstream v0\.1\.13 to v0\.1\.14\./);
  assert.match(notes, /No fork changes since the previous release\./);
});

test("reads the upstream base from a fork tag", () => {
  assert.equal(upstreamTagOf("v0.1.13-fork.9"), "v0.1.13");
  assert.equal(upstreamTagOf("v0.1.13-nightly.1"), null);
});
