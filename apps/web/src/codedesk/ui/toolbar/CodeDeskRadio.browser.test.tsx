import type { DesktopMusicControlInput, DesktopNowPlaying } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "~/index.css";

import { render } from "../../../../test/render";
import { CodeDeskRadio } from "./CodeDeskRadio";

/** Streams nothing: records each element asked to play, and settles the play as `outcome` does. */
function stubPlay(outcome: () => Promise<void> = () => Promise.resolve()) {
  const players: HTMLMediaElement[] = [];
  const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    players.push(this);
    return outcome();
  });
  return { players, [Symbol.dispose]: () => play.mockRestore() };
}

/** A desktop bridge that drives Spotify, playing a song with no previous track. */
function stubMusicBridge() {
  vi.stubGlobal("desktopBridge", {
    getMusicApps: async () => ["spotify"],
    controlMusic: async ({ app }: DesktopMusicControlInput): Promise<DesktopNowPlaying> => ({
      app,
      state: "playing",
      title: "Song",
      artist: "Band",
      canToggle: true,
      canNext: true,
      canPrevious: false,
    }),
  });
  return {
    [Symbol.dispose]: () => {
      vi.unstubAllGlobals();
      localStorage.removeItem("t3code:codedesk:radio");
    },
  };
}

it("offers no source choice without the desktop bridge", async () => {
  await using screen = await render(<CodeDeskRadio />);

  await expect.element(screen.getByRole("button", { name: "Play the radio" })).toBeVisible();
  await expect
    .element(screen.getByRole("button", { name: /^Radio source/ }))
    .not.toBeInTheDocument();
});

it("drives a desktop music app chosen as the source", async () => {
  using _bridge = stubMusicBridge();
  await using screen = await render(<CodeDeskRadio />);

  await screen.getByRole("button", { name: "Radio source: Web radio" }).click();
  await page.getByRole("menuitemradio", { name: "Spotify" }).click();

  await expect.element(screen.getByText("Song · Band")).toBeInTheDocument();
  await expect.element(screen.getByRole("button", { name: "Pause" })).toBeEnabled();
  await expect.element(screen.getByRole("button", { name: "Previous track" })).toBeDisabled();
  await expect
    .element(screen.getByRole("button", { name: "Play the radio" }))
    .not.toBeInTheDocument();
});

it("shows a play/pause at once, before the music app reports it", async () => {
  using _bridge = stubMusicBridge();
  const playing = window.desktopBridge!.controlMusic!;
  vi.stubGlobal("desktopBridge", {
    ...window.desktopBridge,
    // The toggle never answers: only the click can have changed the button.
    controlMusic: (input: DesktopMusicControlInput) =>
      input.action === "toggle" ? new Promise<DesktopNowPlaying>(() => {}) : playing(input),
  });
  await using screen = await render(<CodeDeskRadio />);
  await screen.getByRole("button", { name: "Radio source: Web radio" }).click();
  await page.getByRole("menuitemradio", { name: "Spotify" }).click();

  await screen.getByRole("button", { name: "Pause" }).click();

  await expect.element(screen.getByRole("button", { name: "Play" })).toBeEnabled();
});

it("follows a change made outside T3 Code as the desktop reports it", async () => {
  using _bridge = stubMusicBridge();
  const playing = window.desktopBridge!.controlMusic!;
  let reportChange: (now: DesktopNowPlaying) => void = () => undefined;
  vi.stubGlobal("desktopBridge", {
    ...window.desktopBridge,
    watchMusic: () =>
      new Promise<DesktopNowPlaying>((resolve) => {
        reportChange = resolve;
      }),
  });
  await using screen = await render(<CodeDeskRadio />);
  await screen.getByRole("button", { name: "Radio source: Web radio" }).click();
  await page.getByRole("menuitemradio", { name: "Spotify" }).click();
  await expect.element(screen.getByRole("button", { name: "Pause" })).toBeEnabled();

  reportChange({ ...(await playing({ app: "spotify", action: null })), state: "paused" });

  await expect.element(screen.getByRole("button", { name: "Play" })).toBeEnabled();
});

it("lets go of the stream when the radio unmounts", async () => {
  using audio = stubPlay();
  {
    await using screen = await render(<CodeDeskRadio />);
    await screen.getByRole("button", { name: "Play the radio" }).click();
    await expect.element(screen.getByRole("button", { name: "Stop the radio" })).toBeVisible();
    expect(audio.players[0]?.getAttribute("src")).toMatch(/^https:/);
  }

  expect(audio.players[0]?.getAttribute("src")).toBeNull();
});

it("lets go of the stream when a music app becomes the source", async () => {
  using _bridge = stubMusicBridge();
  using audio = stubPlay();
  await using screen = await render(<CodeDeskRadio />);
  await screen.getByRole("button", { name: "Play the radio" }).click();
  await expect.element(screen.getByRole("button", { name: "Stop the radio" })).toBeVisible();

  await screen.getByRole("button", { name: "Radio source: Web radio" }).click();
  await page.getByRole("menuitemradio", { name: "Spotify" }).click();

  await expect.element(screen.getByText("Song · Band")).toBeInTheDocument();
  expect(audio.players[0]?.getAttribute("src")).toBeNull();
});

it.each([
  { refusal: "NotAllowedError", button: "Play the radio", unreachable: false },
  { refusal: "AbortError", button: "Stop the radio", unreachable: false },
  { refusal: "NotSupportedError", button: "Play the radio", unreachable: true },
])(
  "shows a refused play ($refusal) as the radio state",
  async ({ refusal, button, unreachable }) => {
    using _audio = stubPlay(() => Promise.reject(new DOMException("refused", refusal)));
    await using screen = await render(<CodeDeskRadio />);

    await screen.getByRole("button", { name: "Play the radio" }).click();

    await expect.element(screen.getByRole("button", { name: button })).toBeVisible();
    const failure = expect.element(screen.getByText(/Station unreachable/));
    await (unreachable ? failure.toBeVisible() : failure.not.toBeInTheDocument());
  },
);

it("shows a stream that breaks while playing as unreachable", async () => {
  using audio = stubPlay();
  await using screen = await render(<CodeDeskRadio />);
  await screen.getByRole("button", { name: "Play the radio" }).click();
  await expect.element(screen.getByRole("button", { name: "Stop the radio" })).toBeVisible();

  audio.players[0]?.dispatchEvent(new Event("error"));

  await expect.element(screen.getByText(/Station unreachable/)).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "Play the radio" })).toBeVisible();
});
