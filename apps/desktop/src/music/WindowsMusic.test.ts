import { assert, describe, it } from "@effect/vitest";

import { fakeProcesses } from "./fakeWorkerProcess.ts";
import {
  appsFromWindowsTraces,
  makeWindowsMusic,
  nowPlayingFromSession,
  sessionIdsFromValue,
} from "./WindowsMusic.ts";

const reply = (value: unknown) => `${JSON.stringify({ ok: true, value })}\n`;

describe("nowPlayingFromSession", () => {
  it("exposes only the controls the app's session enables", () => {
    assert.deepEqual(
      nowPlayingFromSession("spotify", {
        state: "playing",
        title: "Été",
        artist: "Artist",
        controls: { toggle: true, next: false, previous: true },
      }),
      {
        app: "spotify",
        state: "playing",
        title: "Été",
        artist: "Artist",
        canToggle: true,
        canNext: false,
        canPrevious: true,
      },
    );
  });

  it("reports an app without a media session as closed", () => {
    assert.equal(nowPlayingFromSession("music", null).state, "closed");
  });

  it("treats an empty title as unknown and an unexpected status as stopped", () => {
    const now = nowPlayingFromSession("music", {
      state: "changing",
      title: "",
      artist: "",
      controls: {},
    });
    assert.deepEqual(
      [now.state, now.title, now.artist, now.canToggle],
      ["stopped", null, null, false],
    );
  });
});

describe("appsFromWindowsTraces", () => {
  it.each<[string, Parameters<typeof appsFromWindowsTraces>[0], string[]]>([
    [
      "a Spotify executable",
      { spotifyExecutable: true, appxPackages: "", sessionIds: [] },
      ["spotify"],
    ],
    [
      "the Store packages",
      {
        spotifyExecutable: false,
        appxPackages: "SpotifyAB.SpotifyMusic\nAppleInc.AppleMusicWin\n",
        sessionIds: [],
      },
      ["spotify", "music"],
    ],
    [
      "a portable player's media session",
      {
        spotifyExecutable: false,
        appxPackages: "",
        sessionIds: ["AppleInc.AppleMusicWin_x!App", "chrome.exe"],
      },
      ["music"],
    ],
    ["nothing", { spotifyExecutable: false, appxPackages: "", sessionIds: ["chrome.exe"] }, []],
  ])("finds apps from %s", (_name, traces, expected) => {
    assert.sameMembers([...appsFromWindowsTraces(traces)], expected);
  });
});

describe("sessionIdsFromValue", () => {
  it("keeps a lone id that PowerShell serialized as a string, and ignores the empty object it emits for none", () => {
    assert.deepEqual(sessionIdsFromValue("Spotify.exe"), ["Spotify.exe"]);
    assert.deepEqual(sessionIdsFromValue({}), []);
    assert.deepEqual(sessionIdsFromValue(["a", "b"]), ["a", "b"]);
  });
});

describe("makeWindowsMusic", () => {
  it("sends the chosen action for the chosen app and maps the session it gets back", async () => {
    const { spawned, start } = fakeProcesses();
    const music = makeWindowsMusic(start);
    const pending = music.control("spotify", "next");
    assert.deepEqual(spawned[0]!.written, ['{"app":"spotify","action":"next"}\n']);
    spawned[0]!.reply(
      reply({
        state: "paused",
        title: "T",
        artist: "A",
        controls: { toggle: true, next: true, previous: true },
      }),
    );
    const now = await pending;
    assert.deepEqual([now.state, now.title, now.canNext], ["paused", "T", true]);
    music.close();
  });

  it("reports closed, without replaying the action, when the worker dies mid-command", async () => {
    const { spawned, start } = fakeProcesses();
    const music = makeWindowsMusic(start);
    const pending = music.control("music", "toggle");
    spawned[0]!.crash();
    assert.equal((await pending).state, "closed");
    assert.lengthOf(spawned, 1);
    assert.deepEqual(spawned[0]!.written, ['{"app":"music","action":"toggle"}\n']);
  });

  it("starts a fresh read after an action instead of joining one begun before it", async () => {
    const { spawned, start } = fakeProcesses();
    const music = makeWindowsMusic(start);
    const before = music.control("spotify", null);
    const action = music.control("spotify", "next");
    const after = music.control("spotify", null);
    assert.notStrictEqual(after, before);
    spawned[0]!.reply(reply({ state: "playing", title: "Old" }));
    spawned[0]!.reply(reply({ state: "playing", title: "Skipped" }));
    spawned[0]!.reply(reply({ state: "playing", title: "New" }));
    assert.equal((await after).title, "New");
    await Promise.all([before, action]);
    music.close();
  });

  it("shares one read between concurrent polls but never merges an action into it", async () => {
    const { spawned, start } = fakeProcesses();
    const music = makeWindowsMusic(start);
    const first = music.control("spotify", null);
    const second = music.control("spotify", null);
    assert.strictEqual(first, second);
    spawned[0]!.reply(reply(null));
    await first;
    const action = music.control("spotify", "toggle");
    assert.notStrictEqual(action, first);
    spawned[0]!.reply(reply(null));
    await action;
    assert.lengthOf(spawned[0]!.written, 2);
    music.close();
  });
});
