// oxlint-disable effecttsgo/node-builtin-import -- osascript is one bounded command per request; its stderr carries the Automation refusal code.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import type { DesktopMusicAction, DesktopMusicApp, DesktopNowPlaying } from "@t3tools/contracts";

import { closedNowPlaying } from "./NowPlaying.ts";

const APP_NAMES: Readonly<Record<DesktopMusicApp, string>> = {
  spotify: "Spotify",
  music: "Music",
};

const APP_LOCATIONS: Readonly<Record<DesktopMusicApp, readonly string[]>> = {
  music: ["/System/Applications/Music.app"],
  spotify: [
    "/Applications/Spotify.app",
    NodePath.join(NodeOS.homedir(), "Applications", "Spotify.app"),
  ],
};

const COMMANDS: Readonly<Record<DesktopMusicAction, string>> = {
  toggle: "playpause",
  next: "next track",
  previous: "previous track",
};

const FIELD = "\u001f";

/**
 * The page only picks an app and an action from fixed sets, so no input is ever spliced into the script.
 * An app that is not running answers "closed" without being launched.
 */
export function musicScript(app: DesktopMusicApp, action: DesktopMusicAction | null): string[] {
  const name = APP_NAMES[app];
  return [
    `if not (application "${name}" is running) then return "closed"`,
    `tell application "${name}"`,
    ...(action ? [`  ${COMMANDS[action]}`] : []),
    "  set s to player state as string",
    '  if s is "stopped" then return s',
    "  set t to current track",
    '  set n to ""',
    '  set a to ""',
    "  try",
    "    set n to name of t",
    "  end try",
    "  try",
    "    set a to artist of t",
    "  end try",
    "  return s & (character id 31) & n & (character id 31) & a",
    "end tell",
  ];
}

/** `denied`: the user (or macOS) refused control of the app (error -1743, System Settings > Privacy > Automation). */
const deniedMusic = (app: DesktopMusicApp): DesktopNowPlaying => ({
  ...closedNowPlaying(app),
  state: "denied",
});

const isAutomationDenied = (stderr: string) => /-1743/.test(stderr);

export function nowPlayingFromScript(app: DesktopMusicApp, output: string): DesktopNowPlaying {
  const [state, title, artist] = output.split(FIELD);
  if (state === "stopped") return { ...closedNowPlaying(app), state: "stopped", canToggle: true };
  if (state !== "playing" && state !== "paused") return closedNowPlaying(app);
  return {
    app,
    state,
    title: title || null,
    artist: artist || null,
    canToggle: true,
    canNext: true,
    canPrevious: true,
  };
}

function runScript(lines: readonly string[]): Promise<{ stdout: string; stderr: string } | null> {
  return new Promise((resolve) => {
    NodeChildProcess.execFile(
      "/usr/bin/osascript",
      lines.flatMap((line) => ["-e", line]),
      { timeout: 5_000 },
      (error, stdout, stderr) =>
        resolve(
          error
            ? { stdout: "", stderr: stderr || "error" }
            : { stdout: stdout.replace(/\n$/, ""), stderr },
        ),
    );
  });
}

export const macMusicApps = (): readonly DesktopMusicApp[] =>
  (["spotify", "music"] as const).filter((app) => APP_LOCATIONS[app].some(NodeFS.existsSync));

export async function controlMacMusic(
  app: DesktopMusicApp,
  action: DesktopMusicAction | null,
): Promise<DesktopNowPlaying> {
  const result = await runScript(musicScript(app, action));
  if (result === null) return closedNowPlaying(app);
  if (isAutomationDenied(result.stderr)) return deniedMusic(app);
  return result.stdout === "" ? closedNowPlaying(app) : nowPlayingFromScript(app, result.stdout);
}
