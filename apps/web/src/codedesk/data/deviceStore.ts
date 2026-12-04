import * as Schema from "effect/Schema";

import { useLocalStorage, writeLocalStorageValue } from "../../hooks/useLocalStorage";
import type { ChosenSeat } from "../model/office";
import type { FractionRect } from "../model/threadWindow";

// What CodeDesk keeps on this device only: which rooms show, where characters were dragged, and
// the radio's settings.
// The cameras are kept by engine/useCamera. Unreadable values read as the defaults.

const ROOM_FILTER_KEY = "t3code:codedesk:room-filter";
const PinnedOnly = Schema.Boolean;

export function usePinnedOnly(): [boolean, (pinnedOnly: boolean) => void] {
  return useLocalStorage(ROOM_FILTER_KEY, false, PinnedOnly);
}

export function togglePinnedOnly(): void {
  writeLocalStorageValue(ROOM_FILTER_KEY, (pinnedOnly) => !pinnedOnly, false, PinnedOnly);
}

const CHOSEN_SEATS_KEY = "t3code:codedesk:chosen-seats";
const ChosenSeats = Schema.Record(
  Schema.String,
  Schema.Struct({
    roomKey: Schema.String,
    seat: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  }),
);
const NO_CHOSEN_SEATS: Readonly<Record<string, ChosenSeat>> = {};

/** By thread key: the desk the user dragged its character to. */
export function useChosenSeats(): Readonly<Record<string, ChosenSeat>> {
  return useLocalStorage(CHOSEN_SEATS_KEY, NO_CHOSEN_SEATS, ChosenSeats)[0];
}

export function chooseSeat(threadKey: string, chosen: ChosenSeat): void {
  writeLocalStorageValue(
    CHOSEN_SEATS_KEY,
    (all) => ({ ...all, [threadKey]: chosen }),
    NO_CHOSEN_SEATS,
    ChosenSeats,
  );
}

const RADIO_KEY = "t3code:codedesk:radio";
const RadioPrefs = Schema.Struct({
  station: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  volume: Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 })),
  /** The web radio, or a music app on the desktop computer that the radio drives instead. */
  source: Schema.Literals(["radio", "spotify", "music"]),
});
export type RadioPrefs = typeof RadioPrefs.Type;
const DEFAULT_RADIO: RadioPrefs = { station: 0, volume: 0.5, source: "radio" };

/** The radio's station, volume and source. */
export function useRadioPrefs(): [RadioPrefs, (change: Partial<RadioPrefs>) => void] {
  const [prefs, setPrefs] = useLocalStorage(RADIO_KEY, DEFAULT_RADIO, RadioPrefs);
  return [prefs, (change) => setPrefs((current) => ({ ...current, ...change }))];
}

export type ThreadDisplay = "window" | "panel";
const THREAD_DISPLAY_KEY = "t3code:codedesk:thread-display";
const ThreadDisplaySchema = Schema.Literals(["window", "panel"]);

/** Whether CodeDesk shows the open thread in a floating window over the scene or beside it. */
export function useThreadDisplay(): [ThreadDisplay, (display: ThreadDisplay) => void] {
  return useLocalStorage(THREAD_DISPLAY_KEY, "window", ThreadDisplaySchema);
}

const THREAD_WINDOW_KEY = "t3code:codedesk:thread-window";
const Fraction = Schema.Finite.check(
  Schema.isGreaterThanOrEqualTo(0),
  Schema.isLessThanOrEqualTo(1),
);
const ThreadWindowRect = Schema.NullOr(
  Schema.Struct({ x: Fraction, y: Fraction, width: Fraction, height: Fraction }),
);

/** Where the thread window was left, as fractions of the scene; null puts it at its default. */
export function useThreadWindowRect(): [FractionRect | null, (rect: FractionRect | null) => void] {
  return useLocalStorage<FractionRect | null, FractionRect | null>(
    THREAD_WINDOW_KEY,
    null,
    ThreadWindowRect,
  );
}
