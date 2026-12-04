import type { DesktopMusicAction, DesktopMusicApp, DesktopNowPlaying } from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { controlMacMusic, macMusicApps } from "./MacMusic.ts";
import { closedNowPlaying } from "./NowPlaying.ts";
import { makeWindowsMusic } from "./WindowsMusic.ts";

/** The user's own Spotify and Apple Music, driven through the OS media controls (no account, no API key). */
export class DesktopMusic extends Context.Service<
  DesktopMusic,
  {
    readonly apps: Effect.Effect<readonly DesktopMusicApp[]>;
    readonly control: (
      app: DesktopMusicApp,
      action: DesktopMusicAction | null,
    ) => Effect.Effect<DesktopNowPlaying>;
  }
>()("@t3tools/desktop/music/DesktopMusic") {}

export const layer = Layer.effect(
  DesktopMusic,
  Effect.gen(function* () {
    const platform = yield* HostProcess.Platform;

    if (platform === "win32") {
      // The SMTC worker is spawned on first use; quitting the app kills it.
      const windows = yield* Effect.acquireRelease(Effect.sync(makeWindowsMusic), (music) =>
        Effect.sync(music.close),
      );
      return DesktopMusic.of({
        apps: Effect.promise(() => windows.apps()),
        control: Effect.fn("DesktopMusic.control")((app, action) =>
          Effect.promise(() => windows.control(app, action)),
        ),
      });
    }

    if (platform === "darwin") {
      return DesktopMusic.of({
        apps: Effect.sync(macMusicApps),
        control: Effect.fn("DesktopMusic.control")((app, action) =>
          Effect.promise(() => controlMacMusic(app, action)),
        ),
      });
    }

    return DesktopMusic.of({
      apps: Effect.succeed([]),
      control: Effect.fn("DesktopMusic.control")((app) => Effect.succeed(closedNowPlaying(app))),
    });
  }),
);
