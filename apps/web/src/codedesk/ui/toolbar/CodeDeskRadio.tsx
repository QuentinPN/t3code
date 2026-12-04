import type { DesktopMusicAction, DesktopMusicApp, DesktopNowPlaying } from "@t3tools/contracts";
import { useGT } from "gt-react";
import {
  ChevronDownIcon,
  MusicIcon,
  PauseIcon,
  PlayIcon,
  RadioIcon,
  SkipBackIcon,
  SkipForwardIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "../../../components/ui/button";
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "../../../components/ui/menu";
import { Popover, PopoverPopup, PopoverTrigger } from "../../../components/ui/popover";
import { type RadioPrefs, useRadioPrefs } from "../../data/deviceStore";
import { ToolbarButton, ToolbarPill, ToolbarTooltip } from "./ToolbarParts";

/** Direct MP3 streams, from OpenSpace's radio (their names come from the streams' own headers). */
const STATIONS = [
  { name: "Lofi Hip Hop Radio", url: "https://stream.zeno.fm/0r0xa792kwzuv" },
  { name: "I♥Chillhop", url: "https://streams.ilovemusic.de/iloveradio17.mp3" },
  { name: "laut.fm Lofi", url: "https://stream.laut.fm/lofi" },
] as const;

/** How often the remote asks the music app what it plays when the desktop cannot tell it of changes. */
const POLL_MS = 3000;
const NO_APPS: readonly DesktopMusicApp[] = [];

type Source = RadioPrefs["source"];
type Status = "off" | "loading" | "on" | "failed";
type Gt = ReturnType<typeof useGT>;

function sourceName(gt: Gt, source: Source) {
  if (source === "radio") return gt`Web radio`;
  if (source === "music") return gt({ context: "Apple's music app" })`Music`;
  // oxlint-disable-next-line t3code/no-untranslated-copy -- A product name.
  return "Spotify";
}

/** The music apps the desktop app can drive; none on the web or without them installed. */
function useMusicApps() {
  const [apps, setApps] = useState(NO_APPS);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Asks the desktop bridge, outside React, once.
  useEffect(() => {
    const bridge = window.desktopBridge;
    let live = true;
    void bridge?.getMusicApps?.().then(
      (found) => {
        if (live) setApps(found);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  return apps;
}

/** The office radio: live lo-fi streams, or the remote of a music app on the desktop computer. */
export function CodeDeskRadio() {
  const gt = useGT();
  const [prefs, setPrefs] = useRadioPrefs();
  const apps = useMusicApps();
  const chosen = prefs.source;
  const source: Source = chosen !== "radio" && apps.includes(chosen) ? chosen : "radio";
  return (
    <ToolbarPill aria-label={gt`Radio`}>
      {apps.length > 0 ? (
        <SourcePicker
          source={source}
          options={["radio", ...apps]}
          onChoose={(next) => setPrefs({ source: next })}
        />
      ) : null}
      {source === "radio" ? (
        <Stations
          station={Math.min(prefs.station, STATIONS.length - 1)}
          volume={prefs.volume}
          onChange={setPrefs}
        />
      ) : (
        <Remote key={source} app={source} />
      )}
    </ToolbarPill>
  );
}

function SourcePicker({
  source,
  options,
  onChoose,
}: {
  readonly source: Source;
  readonly options: readonly Source[];
  readonly onChoose: (source: Source) => void;
}) {
  const gt = useGT();
  const name = sourceName(gt, source);
  return (
    <Menu>
      <ToolbarTooltip
        label={gt`Choose what the radio plays`}
        render={
          <MenuTrigger
            render={
              <Button
                size="xs"
                variant="ghost"
                aria-label={gt`Radio source: ${{ source: name }}`}
              />
            }
          />
        }
      >
        {source === "radio" ? <RadioIcon /> : <MusicIcon />}
        <ChevronDownIcon />
      </ToolbarTooltip>
      <MenuPopup align="start">
        <MenuRadioGroup
          value={source}
          onValueChange={(value: Source) => {
            if (options.includes(value)) onChoose(value);
          }}
        >
          {options.map((option) => (
            <MenuRadioItem key={option} value={option} closeOnClick>
              {sourceName(gt, option)}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}

/** Stops a stream and lets go of its connection. */
function silence(player: HTMLAudioElement | null) {
  if (!player) return;
  player.pause();
  player.removeAttribute("src");
  player.load();
}

function Stations({
  station,
  volume,
  onChange,
}: {
  readonly station: number;
  readonly volume: number;
  readonly onChange: (change: Partial<RadioPrefs>) => void;
}) {
  const gt = useGT();
  // Made on the first play: the page opens no stream it was not asked for.
  const audio = useRef<HTMLAudioElement | null>(null);
  const [status, setStatus] = useState<Status>("off");
  const playing = status === "on" || status === "loading";
  const { name } = STATIONS[station] ?? STATIONS[0];

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Stops the stream when the radio leaves the screen.
  useEffect(() => () => silence(audio.current), []);

  const playerOf = () => {
    if (audio.current) return audio.current;
    const player = new Audio();
    player.preload = "none";
    player.addEventListener("playing", () => setStatus("on"));
    player.addEventListener("waiting", () => setStatus("loading"));
    player.addEventListener("error", () =>
      setStatus((current) => (current === "off" ? "off" : "failed")),
    );
    audio.current = player;
    return player;
  };

  /** A live stream is never resumed where it stopped: playing reconnects to now. */
  const listen = (index: number) => {
    const player = playerOf();
    player.volume = volume;
    player.src = (STATIONS[index] ?? STATIONS[0]).url;
    setStatus("loading");
    player.play().catch((error: unknown) => {
      const reason = error instanceof DOMException ? error.name : null;
      // A newer src or a stop interrupts the play before it: not the station failing.
      if (reason === "AbortError") return;
      // The browser refused sound without a click: the radio is simply off.
      if (reason === "NotAllowedError") return setStatus("off");
      setStatus((current) => (current === "off" ? "off" : "failed"));
    });
  };

  const toggle = () => {
    if (!playing) return listen(station);
    silence(audio.current);
    setStatus("off");
  };

  const nextStation = () => {
    const next = (station + 1) % STATIONS.length;
    onChange({ station: next });
    if (status !== "off") listen(next);
  };

  const changeVolume = (next: number) => {
    if (audio.current) audio.current.volume = next;
    onChange({ volume: next });
  };

  const state =
    status === "loading" ? gt`Connecting…` : status === "failed" ? gt`Station unreachable` : null;
  return (
    <>
      <ToolbarButton
        label={playing ? gt`Stop the radio` : gt`Play the radio`}
        tooltip={playing ? gt`Stop ${{ station: name }}` : gt`Play ${{ station: name }}`}
        onClick={toggle}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </ToolbarButton>
      <span
        aria-live="polite"
        className="w-36 min-w-0 truncate px-1 text-xs group-data-stretched/block:w-0 group-data-stretched/block:grow @max-3xl:hidden"
      >
        {name}
        {state ? <span className="text-muted-foreground"> · {state}</span> : null}
      </span>
      <ToolbarButton label={gt`Next station`} onClick={nextStation}>
        <SkipForwardIcon />
      </ToolbarButton>
      <VolumeControl volume={volume} onChange={changeVolume} />
    </>
  );
}

function VolumeControl({
  volume,
  onChange,
}: {
  readonly volume: number;
  readonly onChange: (volume: number) => void;
}) {
  const gt = useGT();
  const percent = Math.round(volume * 100);
  return (
    <Popover>
      <ToolbarTooltip
        label={gt`Volume: ${{ percent }}%`}
        render={
          <PopoverTrigger
            render={<Button size="icon-sm" variant="ghost" aria-label={gt`Volume`} />}
          />
        }
      >
        {volume === 0 ? <VolumeXIcon /> : <Volume2Icon />}
      </ToolbarTooltip>
      <PopoverPopup side="bottom">
        <input
          type="range"
          aria-label={gt`Volume`}
          className="w-32 accent-primary"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(event) => onChange(Number(event.currentTarget.value))}
        />
      </PopoverPopup>
    </Popover>
  );
}

/** The remote of a music app: what it plays, play or pause, previous, next. */
function Remote({ app }: { readonly app: DesktopMusicApp }) {
  const gt = useGT();
  const [now, setNow] = useState<DesktopNowPlaying | null>(null);
  // Bumped by each action: a poll that started before it answers with the state before it.
  const actions = useRef(0);
  const name = sourceName(gt, app);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Follows the music app, outside React, only while the page is visible.
  useEffect(() => {
    const bridge = window.desktopBridge;
    let live = true;
    let following = false;
    const read = async () => bridge?.controlMusic?.({ app, action: null });
    const pause = () => new Promise((resolve) => setTimeout(resolve, POLL_MS));
    // An answer asked before an action is the state before it: dropped, the action's own answer stands.
    const show = async (ask: () => Promise<DesktopNowPlaying | undefined>) => {
      const asked = actions.current;
      const next = await ask().catch(() => undefined);
      if (live && next && asked === actions.current) setNow(next);
      return next;
    };
    // The desktop answers a watch as soon as the app changes; an older one without it is polled.
    const follow = async () => {
      if (following) return;
      following = true;
      await show(read);
      // `live` is cleared by the effect's cleanup, between two awaits.
      for (;;) {
        if (!live || document.hidden) break;
        const watch = bridge?.watchMusic;
        const next = await show(async () => (watch ? watch(app) : pause().then(read)));
        if (!next) await pause();
      }
      following = false;
    };
    const onVisibility = () => {
      if (!document.hidden) void follow();
    };
    void follow();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [app]);

  const act = (action: DesktopMusicAction) => {
    const sent = ++actions.current;
    // The music app reacts at once; the icon should too, not when its state is next read.
    if (action === "toggle") {
      setNow((current) =>
        current?.state === "playing" || current?.state === "paused" || current?.state === "stopped"
          ? { ...current, state: current.state === "playing" ? "paused" : "playing" }
          : current,
      );
    }
    void window.desktopBridge?.controlMusic?.({ app, action }).then(
      (next) => {
        if (sent === actions.current) setNow(next);
      },
      () => undefined,
    );
  };

  const state = now?.state;
  const reachable = now !== null && state !== "closed" && state !== "denied";
  const shown =
    state === "closed"
      ? gt`Open ${{ app: name }} to control it here`
      : state === "denied"
        ? gt`Allow T3 Code to control ${{ app: name }} in your system settings`
        : now?.title
          ? now.artist
            ? `${now.title} · ${now.artist}`
            : now.title
          : now
            ? gt`Nothing playing`
            : name;
  const pauses = state === "playing";
  return (
    <>
      <ToolbarButton
        label={
          pauses ? gt({ context: "verb, music" })`Pause` : gt({ context: "verb, music" })`Play`
        }
        disabled={!reachable || !now.canToggle}
        onClick={() => act("toggle")}
      >
        {pauses ? <PauseIcon /> : <PlayIcon />}
      </ToolbarButton>
      <ToolbarTooltip
        label={shown}
        render={
          <span
            aria-live="polite"
            className="w-44 min-w-0 truncate px-1 text-xs group-data-stretched/block:w-0 group-data-stretched/block:grow @max-3xl:hidden"
          />
        }
      >
        {shown}
      </ToolbarTooltip>
      <ToolbarButton
        label={gt`Previous track`}
        disabled={!reachable || !now.canPrevious}
        onClick={() => act("previous")}
      >
        <SkipBackIcon />
      </ToolbarButton>
      <ToolbarButton
        label={gt`Next track`}
        disabled={!reachable || !now.canNext}
        onClick={() => act("next")}
      >
        <SkipForwardIcon />
      </ToolbarButton>
    </>
  );
}
