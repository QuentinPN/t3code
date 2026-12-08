---
name: fork-update
description: Update this T3 Code fork to the latest upstream stable release without breaking its built-in extensions. Use when the user asks to update the fork, or when the "Update fork" button starts a thread.
---

# Updating the fork

This repo is a personal fork of `pingdotgg/t3code`. Branch `fork-dev` holds the fork's own commits (built-in extensions under `apps/web/src/fork/`, plus small hook points in upstream files) on top of an upstream **stable** release tag; new features land there and are tried from a dev server. Branch `fork` is the stable channel: it is never committed to, only moved to a tested `fork-dev` commit, and each move builds a release. Branch `main` mirrors `upstream/main` and never gets fork commits.

Talk to the user in French. You run inside the T3 Code app being updated: never kill T3 processes, never install the new build yourself, never touch `~/.t3/userdata`.

## 1. Find the target

```sh
git status --short                      # must be clean; otherwise stop and ask
git fetch origin
git switch fork-dev && git merge --ff-only origin/fork-dev   # another machine may have pushed since this clone last pulled
PENDING=$(git log --oneline origin/fork..fork-dev)   # features not released yet; see step 4
git fetch upstream --tags
TAG=$(gh release view -R pingdotgg/t3code --json tagName -q .tagName)   # latest stable, no prereleases
BASE=$(git merge-base fork-dev upstream/main)   # where the fork commits start; may be past a stable tag
```

If `git merge-base --is-ancestor $TAG fork-dev` succeeds, the fork is already up to date: say so and stop.

Claim the update before any work, so that several environments (or several T3 Code windows) never run it twice:

```sh
CLAIM=$(git commit-tree "$TAG^{tree}" -p "$TAG^{commit}" -m "claim fork update $TAG by $(hostname) at $(date -u +%FT%TZ)")
git push origin "$CLAIM:refs/heads/fork-update/$TAG"
```

The claim commit is unique to this run. If the push is rejected as non-fast-forward, another environment already claimed `$TAG`: tell the user, in French, that another environment is already handling `$TAG`, and stop without touching anything. Never use `--force` here. The claim branch stays as a record. After a semantic conflict, stop and wait for the user as described below; the claim keeps other environments from retrying. To run it again after their decision, either continue in the same thread, or delete the claim (`git push origin --delete fork-update/$TAG`) and start a new update.

Read the release notes (`gh release view $TAG -R pingdotgg/t3code`) and `git log --oneline $BASE..$TAG` so you can tell the user what changed.

## 2. Rebase

```sh
git branch -f fork-backup fork-dev
git rebase --onto $TAG $BASE fork-dev
```

Once the rebase is done, set `UPSTREAM_BASE_TAG` in `apps/web/src/fork/upstreamBase.ts` to `$TAG` and commit it as `chore(fork): base on $TAG`. The app compares upstream's latest release against this constant, not against `package.json`, which upstream bumps only after tagging.

For each conflict, decide whether it is **mechanical** or **semantic**:

- **Mechanical** (both intents are clear and compatible: moved or renamed code, adjacent edits, changed imports, a reformatted block): resolve it keeping upstream's change and re-applying ours, then `git rebase --continue`.
- **Semantic** (upstream changed, removed or redesigned the behavior one of our extensions modifies, or you would have to guess which side wins): `git rebase --abort`, then stop and report. Say which upstream commit/PR changed what, which extension it touches, and 2-3 options (adapt the extension, drop it, keep upstream's new behavior). Do not pick for the user.

Upstream files we touch are listed by `git diff --stat $TAG fork-dev -- . ':!apps/web/src/fork' ':!.agents/skills/fork-update'` after the rebase (or `$BASE` before it).

## 3. Verify

```sh
npx -y pnpm@$(node -p "require('./package.json').packageManager.split('@')[1]") install
npx vp test run apps/web/src/fork <test files changed by fork commits>
npx vp lint <files changed by fork commits>
npx vp run --filter @t3tools/web typecheck   # plus desktop/server packages if fork commits touch them
```

List fork-touched files with `git diff --name-only $TAG fork-dev`. Do not run repo-wide checks. Fix failures caused by the update; if a fix needs a design decision, stop and report as for a semantic conflict (`git reset --hard fork-backup` restores the previous state).

Then check every extension in Settings → Extensions still works in the real app: follow `.agents/skills/test-t3-app` against a dev home, never the live install.

## 4. Publish and build

```sh
git push --force-with-lease origin fork-dev
git push origin upstream/main:main      # keep the mirror current
git push origin refs/tags/$TAG          # the release notes step needs the upstream tag on the fork
```

Only `Fork release` may run on the fork: the repo is public and its Android job uses the self-hosted homeserver runner. GitHub activates any workflow file upstream adds, so disable every other active one after each push:

```sh
gh workflow list -R QuentinPN/t3code --json id,name,state \
  -q '.[] | select(.state == "active" and .name != "Fork release") | .id' \
  | xargs -r -n1 gh workflow disable -R QuentinPN/t3code
```

Before any push to `fork`, check the display version: the workflow refuses a release title already published, and fails only after the push.

```sh
V=$(sed -n 's/^const COD3DESK_VERSION = "\(.*\)";/\1/p' apps/web/src/fork/cod3deskVersion.ts)
gh release list -R QuentinPN/t3code --limit 1000 --json name -q ".[] | select(.name == \"Cod3Desk $V\") | .name"
```

If it prints anything, bump `COD3DESK_VERSION` (minor when the fork or the upstream release adds a feature, patch when both only fix things), commit it as `chore(fork): Cod3Desk <version>` and push `fork-dev` again.

If `$PENDING` was empty, `fork-dev` holds only released features: release it with `git push --force-with-lease=fork origin fork-dev:fork`. Otherwise do not release: tell the user, in French, that the rebased `fork-dev` is pushed, list the `$PENDING` features it would also publish, and wait for them to test them and ask for the release (the same push).

The push to `fork` triggers the `fork-release` workflow (`.github/workflows/fork-release.yml`): it builds the Windows installer as `<base>-fork.<run number>` and publishes it as the latest release of `QuentinPN/t3code`, which installed fork builds pick up as an in-app update. Follow it to the end:

```sh
gh run list -R QuentinPN/t3code --workflow fork-release.yml -L 1
gh run watch -R QuentinPN/t3code <run id> --exit-status
gh release view -R QuentinPN/t3code --json tagName,url   # the release it published
```

If the run fails, read `gh run view -R QuentinPN/t3code <run id> --log-failed`, fix the cause on `fork-dev`, and release again; do not build locally instead.

Tell the user, in French: the new version, the notable upstream changes, conflicts you resolved and how, test results, and the release URL. The app offers the update itself (Settings, or the update prompt). Delete `fork-backup` only once they confirm the new build works.
