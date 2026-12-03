---
name: fork-update
description: Update this T3 Code fork to the latest upstream stable release without breaking its built-in extensions. Use when the user asks to update the fork, or when the "Update fork" button starts a thread.
---

# Updating the fork

This repo is a personal fork of `pingdotgg/t3code`. Branch `fork` holds the fork's own commits (built-in extensions under `apps/web/src/fork/`, plus small hook points in upstream files) on top of an upstream **stable** release tag. Branch `main` mirrors `upstream/main` and never gets fork commits.

Talk to the user in French. You run inside the T3 Code app being updated: never kill T3 processes, never install the new build yourself, never touch `~/.t3/userdata`.

## 1. Find the target

```sh
git status --short                      # must be clean; otherwise stop and ask
git fetch upstream --tags
TAG=$(gh release view -R pingdotgg/t3code --json tagName -q .tagName)   # latest stable, no prereleases
BASE=$(git merge-base fork upstream/main)   # where the fork commits start; may be past a stable tag
```

If `git merge-base --is-ancestor $TAG fork` succeeds, the fork is already up to date: say so and stop.

Read the release notes (`gh release view $TAG -R pingdotgg/t3code`) and `git log --oneline $BASE..$TAG` so you can tell the user what changed.

## 2. Rebase

```sh
git branch -f fork-backup fork
git rebase --onto $TAG $BASE fork
```

Once the rebase is done, set `UPSTREAM_BASE_TAG` in `apps/web/src/fork/upstreamBase.ts` to `$TAG` and commit it as `chore(fork): base on $TAG`. The app compares upstream's latest release against this constant, not against `package.json`, which upstream bumps only after tagging.

For each conflict, decide whether it is **mechanical** or **semantic**:

- **Mechanical** (both intents are clear and compatible: moved or renamed code, adjacent edits, changed imports, a reformatted block): resolve it keeping upstream's change and re-applying ours, then `git rebase --continue`.
- **Semantic** (upstream changed, removed or redesigned the behavior one of our extensions modifies, or you would have to guess which side wins): `git rebase --abort`, then stop and report. Say which upstream commit/PR changed what, which extension it touches, and 2-3 options (adapt the extension, drop it, keep upstream's new behavior). Do not pick for the user.

Upstream files we touch are listed by `git diff --stat $TAG fork -- . ':!apps/web/src/fork' ':!.agents/skills/fork-update'` after the rebase (or `$BASE` before it).

## 3. Verify

```sh
npx -y pnpm@$(node -p "require('./package.json').packageManager.split('@')[1]") install
npx vp test run apps/web/src/fork <test files changed by fork commits>
npx vp lint <files changed by fork commits>
npx vp run --filter @t3tools/web typecheck   # plus desktop/server packages if fork commits touch them
```

List fork-touched files with `git diff --name-only $TAG fork`. Do not run repo-wide checks. Fix failures caused by the update; if a fix needs a design decision, stop and report as for a semantic conflict (`git reset --hard fork-backup` restores the previous state).

Then check every extension in Settings → Extensions still works in the real app: follow `.agents/skills/test-t3-app` against a dev home, never the live install.

## 4. Publish and build

```sh
git push --force-with-lease origin fork
git push origin upstream/main:main      # keep the mirror current
npx vp run dist:desktop:win
```

Tell the user, in French: the new version, the notable upstream changes, conflicts you resolved and how, test results, and the installer path. They install it themselves after closing T3 Code. Delete `fork-backup` only once they confirm the new build works.
