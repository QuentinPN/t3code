// Fork only: decides which fork-release builds a push needs, from the files changed since
// the last published release. Prints `desktop=<bool>` and `android=<bool>` for GITHUB_OUTPUT.
//
// A file inside a workspace package counts for a target when the package is one of that
// target's workspace dependencies (transitively). Docs, skills, Markdown and other workflows
// count for nothing; any other file outside a package (lockfile, root config, this workflow,
// its actions) counts for both.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [base, head = "HEAD"] = process.argv.slice(2);
if (!base) throw new Error("usage: fork-release-targets.mjs <base commit> [head]");

// Mirrors pnpm-workspace.yaml's `packages`.
const WORKSPACE_GLOBS = [
  "apps/*",
  "evals",
  "infra/*",
  "oxlint-plugin-t3code",
  "packages/*",
  "scripts",
];
const DESKTOP_ROOTS = ["@t3tools/desktop", "t3", "@t3tools/web", "@t3tools/scripts"];
const ANDROID_ROOTS = ["@t3tools/mobile", "@t3tools/scripts"];
const IGNORED = [
  /^docs\//,
  /^\.agents\//,
  /^\.repos\//,
  /\.md$/i,
  /^\.github\/(?!workflows\/fork-release\.yml$|actions\/|scripts\/)/,
];

const packageDirs = WORKSPACE_GLOBS.flatMap((glob) =>
  glob.endsWith("/*")
    ? readdirSync(glob.slice(0, -2), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => `${glob.slice(0, -2)}/${entry.name}`)
    : [glob],
).filter((dir) => existsSync(join(dir, "package.json")));

const packages = new Map(
  packageDirs.map((dir) => {
    const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const deps = {
      ...manifest.dependencies,
      ...manifest.devDependencies,
      ...manifest.peerDependencies,
    };
    const workspaceDeps = Object.entries(deps)
      .filter(([, range]) => String(range).startsWith("workspace:"))
      .map(([name]) => name);
    return [manifest.name, { dir, workspaceDeps }];
  }),
);

function closure(roots) {
  const dirs = new Set();
  const pending = roots.filter((name) => packages.has(name));
  const seen = new Set(pending);
  while (pending.length > 0) {
    const pkg = packages.get(pending.pop());
    dirs.add(pkg.dir);
    for (const dep of pkg.workspaceDeps) {
      if (packages.has(dep) && !seen.has(dep)) {
        seen.add(dep);
        pending.push(dep);
      }
    }
  }
  return dirs;
}

const desktopDirs = closure(DESKTOP_ROOTS);
const androidDirs = closure(ANDROID_ROOTS);

const changed = execFileSync("git", ["diff", "--name-only", base, head], { encoding: "utf8" })
  .split("\n")
  .filter(Boolean);

let desktop = false;
let android = false;
for (const file of changed) {
  if (IGNORED.some((pattern) => pattern.test(file))) continue;
  const dir = packageDirs.find((candidate) => file.startsWith(`${candidate}/`));
  if (dir === undefined) {
    desktop = android = true;
    console.error(`both: ${file}`);
    continue;
  }
  if (desktopDirs.has(dir) && !desktop) console.error(`desktop: ${file}`);
  if (androidDirs.has(dir) && !android) console.error(`android: ${file}`);
  desktop ||= desktopDirs.has(dir);
  android ||= androidDirs.has(dir);
}

console.error(`${changed.length} files changed since ${base}`);
console.log(`desktop=${desktop}`);
console.log(`android=${android}`);
