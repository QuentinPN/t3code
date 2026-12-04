import {
  DesktopMusicAppSchema,
  DesktopMusicControlInputSchema,
  DesktopNowPlayingSchema,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import * as DesktopMusic from "../../music/DesktopMusic.ts";
import * as IpcChannels from "../channels.ts";
import * as DesktopIpc from "../DesktopIpc.ts";

export const getMusicApps = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.GET_MUSIC_APPS_CHANNEL,
  payload: Schema.Void,
  result: Schema.Array(DesktopMusicAppSchema),
  handler: Effect.fn("desktop.ipc.music.apps")(function* () {
    return yield* (yield* DesktopMusic.DesktopMusic).apps;
  }),
});

export const controlMusic = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.CONTROL_MUSIC_CHANNEL,
  payload: DesktopMusicControlInputSchema,
  result: DesktopNowPlayingSchema,
  handler: Effect.fn("desktop.ipc.music.control")(function* ({ app, action }) {
    return yield* (yield* DesktopMusic.DesktopMusic).control(app, action);
  }),
});

export const watchMusic = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.WATCH_MUSIC_CHANNEL,
  payload: DesktopMusicAppSchema,
  result: DesktopNowPlayingSchema,
  handler: Effect.fn("desktop.ipc.music.watch")(function* (app) {
    return yield* (yield* DesktopMusic.DesktopMusic).watch(app);
  }),
});
