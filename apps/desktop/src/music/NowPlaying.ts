import type { DesktopMusicApp, DesktopNowPlaying } from "@t3tools/contracts";

export const closedNowPlaying = (app: DesktopMusicApp): DesktopNowPlaying => ({
  app,
  state: "closed",
  title: null,
  artist: null,
  canToggle: false,
  canNext: false,
  canPrevious: false,
});
