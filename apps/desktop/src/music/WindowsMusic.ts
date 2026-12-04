// @effect-diagnostics nodeBuiltinImport:off -- The SMTC worker is a long-lived PowerShell child with a line protocol, outside Effect's one-shot spawner.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import type { DesktopMusicAction, DesktopMusicApp, DesktopNowPlaying } from "@t3tools/contracts";

import { MediaWorker, type MediaWorkerProcess } from "./MediaWorker.ts";
import { closedNowPlaying } from "./NowPlaying.ts";

// Windows 10 1809+: SMTC exposes playback state, metadata and transport commands of each app's own session.
// https://learn.microsoft.com/en-us/uwp/api/windows.media.control.globalsystemmediatransportcontrolssession
const WORKER_SOURCE = `
  $ErrorActionPreference = 'Stop'
  [Console]::InputEncoding = [Text.UTF8Encoding]::new()
  [Console]::OutputEncoding = [Text.UTF8Encoding]::new()
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
  $propertiesType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType=WindowsRuntime]
  $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\u00601' } | Select-Object -First 1
  function Await-Media($operation, $type) {
    $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
    if (-not $task.Wait(5000)) { throw 'Windows media request timed out' }
    return $task.Result
  }
  $manager = Await-Media ($managerType::RequestAsync()) $managerType
  function Read-Media($request) {
    if ($request.kind -eq 'sessions') {
      return ,@($manager.GetSessions() | ForEach-Object { $_.SourceAppUserModelId })
    }
    $pattern = if ($request.app -eq 'spotify') { 'Spotify' } else { 'Apple.*Music' }
    $session = $manager.GetSessions() | Where-Object { $_.SourceAppUserModelId -match $pattern } | Select-Object -First 1
    if (-not $session) { return $null }
    switch ($request.action) {
      'toggle' { $null = Await-Media ($session.TryTogglePlayPauseAsync()) ([bool]) }
      'next' { $null = Await-Media ($session.TrySkipNextAsync()) ([bool]) }
      'previous' { $null = Await-Media ($session.TrySkipPreviousAsync()) ([bool]) }
    }
    $media = Await-Media ($session.TryGetMediaPropertiesAsync()) $propertiesType
    $playback = $session.GetPlaybackInfo()
    $controls = $playback.Controls
    @{
      state = $playback.PlaybackStatus.ToString().ToLowerInvariant()
      title = $media.Title
      artist = $media.Artist
      controls = @{ toggle = $controls.IsPlayPauseToggleEnabled; next = $controls.IsNextEnabled; previous = $controls.IsPreviousEnabled }
    }
  }
  while ($null -ne ($line = [Console]::ReadLine())) {
    try {
      $request = ConvertFrom-Json -InputObject $line
      if ($request.kind -ne 'sessions' -and ($request.app -notin @('spotify', 'music') -or $request.action -notin @('', 'toggle', 'next', 'previous'))) { throw 'Invalid media request' }
      $value = Read-Media $request
      [Console]::WriteLine((@{ ok = $true; value = $value } | ConvertTo-Json -Compress -Depth 5))
    } catch { [Console]::WriteLine('{"ok":false}') }
    [Console]::Out.Flush()
  }
`;

const powershellPath = () =>
  NodePath.join(
    process.env.SystemRoot || "C:\\Windows",
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );

const POWERSHELL_ARGS = ["-NoLogo", "-NoProfile", "-NonInteractive"];

const spawnWorker = (): MediaWorkerProcess =>
  NodeChildProcess.spawn(
    powershellPath(),
    [
      ...POWERSHELL_ARGS,
      "-EncodedCommand",
      Buffer.from(WORKER_SOURCE, "utf16le").toString("base64"),
    ],
    { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] },
  );

export interface WindowsMusic {
  readonly apps: () => Promise<readonly DesktopMusicApp[]>;
  readonly control: (
    app: DesktopMusicApp,
    action: DesktopMusicAction | null,
  ) => Promise<DesktopNowPlaying>;
  readonly close: () => void;
}

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

/** The worker's value for an app's session: `null` when the app has no media session. */
export function nowPlayingFromSession(app: DesktopMusicApp, value: unknown): DesktopNowPlaying {
  if (value === null || value === undefined) return closedNowPlaying(app);
  const session = value as {
    state?: unknown;
    title?: unknown;
    artist?: unknown;
    controls?: { toggle?: unknown; next?: unknown; previous?: unknown } | null;
  };
  return {
    app,
    state: session.state === "playing" || session.state === "paused" ? session.state : "stopped",
    title: text(session.title),
    artist: text(session.artist),
    canToggle: session.controls?.toggle === true,
    canNext: session.controls?.next === true,
    canPrevious: session.controls?.previous === true,
  };
}

/** PowerShell may still unroll a lone id into a string, and no id into `{}`. */
export function sessionIdsFromValue(value: unknown): readonly string[] {
  return (Array.isArray(value) ? value : [value]).filter(
    (id): id is string => typeof id === "string",
  );
}

const APP_SESSION: Readonly<Record<DesktopMusicApp, RegExp>> = {
  spotify: /Spotify/i,
  music: /Apple.*Music/i,
};

/** Installed apps from the three places SMTC-capable players leave a trace on Windows. */
export function appsFromWindowsTraces(traces: {
  readonly spotifyExecutable: boolean;
  readonly appxPackages: string;
  readonly sessionIds: readonly string[];
}): readonly DesktopMusicApp[] {
  const found = new Set<DesktopMusicApp>();
  if (traces.spotifyExecutable || /Spotify/i.test(traces.appxPackages)) found.add("spotify");
  if (/AppleMusic/i.test(traces.appxPackages)) found.add("music");
  for (const id of traces.sessionIds) {
    for (const app of ["spotify", "music"] as const) {
      if (APP_SESSION[app].test(id)) found.add(app);
    }
  }
  return [...found];
}

function hasSpotifyExecutable(): boolean {
  const folders = [
    process.env.APPDATA,
    process.env.LOCALAPPDATA,
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
  ].filter((folder): folder is string => !!folder);
  return folders.some((folder) =>
    [
      NodePath.join(folder, "Spotify", "Spotify.exe"),
      NodePath.join(folder, "Programs", "Spotify", "Spotify.exe"),
    ].some(NodeFS.existsSync),
  );
}

function appxPackageNames(): Promise<string> {
  return new Promise((resolve) => {
    NodeChildProcess.execFile(
      powershellPath(),
      [
        ...POWERSHELL_ARGS,
        "-Command",
        "Get-AppxPackage | Where-Object { $_.Name -match 'Spotify|AppleMusic' } | Select-Object -ExpandProperty Name",
      ],
      { timeout: 15_000, windowsHide: true },
      // Classic installs are still found through their executable.
      (error, stdout) => resolve(error ? "" : stdout),
    );
  });
}

export function makeWindowsMusic(start: () => MediaWorkerProcess = spawnWorker): WindowsMusic {
  const worker = new MediaWorker(start);
  const reads = new Map<DesktopMusicApp, Promise<DesktopNowPlaying>>();
  // Executables and Store packages do not change while the app runs; only sessions are re-read.
  let installed: Promise<{ spotifyExecutable: boolean; appxPackages: string }> | undefined;

  // Windows has no permission prompt for SMTC: a worker failure just means no usable session.
  const read = async (
    app: DesktopMusicApp,
    action: DesktopMusicAction | null,
  ): Promise<DesktopNowPlaying> => {
    try {
      return nowPlayingFromSession(app, await worker.request({ app, action: action ?? "" }));
    } catch {
      return closedNowPlaying(app);
    }
  };

  return {
    apps: async () => {
      installed ??= appxPackageNames().then((appxPackages) => ({
        spotifyExecutable: hasSpotifyExecutable(),
        appxPackages,
      }));
      const [traces, sessionIds] = await Promise.all([
        installed,
        worker.request({ kind: "sessions" }).then(sessionIdsFromValue, () => []),
      ]);
      return appsFromWindowsTraces({ ...traces, sessionIds });
    },
    // Concurrent polls share one read. An action drops it, so a later poll never reuses state read before the action.
    control: (app, action) => {
      if (action) {
        reads.delete(app);
        return read(app, action);
      }
      const pending = reads.get(app);
      if (pending) return pending;
      const next = read(app, null).finally(() => {
        if (reads.get(app) === next) reads.delete(app);
      });
      reads.set(app, next);
      return next;
    },
    close: () => worker.close(),
  };
}
