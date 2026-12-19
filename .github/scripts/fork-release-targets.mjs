// Fork only: prints `desktop=<bool>` and `android=<bool>` for GITHUB_OUTPUT. A changed file counts
// for a target if its package is a (transitive) workspace dependency of it. Docs, skills, Markdown
// and other workflows count for nothing; other files outside a package count for both.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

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
    ? NodeFS.readdirSync(glob.slice(0, -2), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => `${glob.slice(0, -2)}/${entry.name}`)
    : [glob],
).filter((dir) => NodeFS.existsSync(NodePath.join(dir, "package.json")));

const packages = new Map(
  packageDirs.map((dir) => {
    const manifest = JSON.parse(NodeFS.readFileSync(NodePath.join(dir, "package.json"), "utf8"));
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

const changed = NodeChildProcess.execFileSync(
  "git",
  ["diff", "--no-renames", "--name-only", base, head, "--", ".", ":!.repos"],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
)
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
