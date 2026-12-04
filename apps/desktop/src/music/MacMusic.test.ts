import { assert, describe, it } from "@effect/vitest";

import { musicScript, nowPlayingFromScript } from "./MacMusic.ts";

describe("musicScript", () => {
  it("returns before the app is addressed when it is not running, so it is never launched", () => {
    for (const app of ["spotify", "music"] as const) {
      const lines = musicScript(app, "toggle");
      const guard = lines.findIndex((line) => line.includes("is running"));
      const firstTell = lines.findIndex((line) => line.startsWith("tell application"));
      const command = lines.findIndex((line) => line.includes("playpause"));
      assert.equal(guard, 0);
      assert.isBelow(guard, firstTell);
      assert.isAbove(command, firstTell);
    }
  });

  it("sends no transport command when only reading", () => {
    assert.notMatch(musicScript("spotify", null).join("\n"), /playpause|next track|previous track/);
  });
});

describe("nowPlayingFromScript", () => {
  it("reads the state, title and artist of a playing track", () => {
    assert.deepEqual(nowPlayingFromScript("spotify", "playing\u001fSong\u001fBand"), {
      app: "spotify",
      state: "playing",
      title: "Song",
      artist: "Band",
      canToggle: true,
      canNext: true,
      canPrevious: true,
    });
  });

  it("lets a stopped player be started but not skipped", () => {
    const now = nowPlayingFromScript("music", "stopped");
    assert.deepEqual(
      [now.state, now.canToggle, now.canNext, now.canPrevious],
      ["stopped", true, false, false],
    );
  });

  it("reports a closed app", () => {
    assert.equal(nowPlayingFromScript("music", "closed").state, "closed");
  });
});
