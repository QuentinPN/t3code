import * as Schema from "effect/Schema";

import { useLocalStorage, writeLocalStorageValue } from "../../hooks/useLocalStorage";
import type { ChosenSeat } from "../model/office";
import type { FractionRect } from "../model/floatingWindow";
import {
  type BlockPlacement,
  MAX_BLOCK_SCALE,
  MIN_BLOCK_SCALE,
  type ToolbarBlockId,
} from "../model/toolbarLayout";

// What CodeDesk keeps on this device only: which rooms show, where characters were dragged, the
// radio's settings, and where the toolbar's blocks were moved.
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

/** A floating window over the scene, or a panel beside it. */
export type WindowDisplay = "window" | "panel";
const WindowDisplaySchema = Schema.Literals(["window", "panel"]);

const useWindowDisplay = (key: string) => useLocalStorage(key, "window", WindowDisplaySchema);

/** How CodeDesk shows the open thread. */
export const useThreadDisplay = () => useWindowDisplay("t3code:codedesk:thread-display");

/** How CodeDesk shows the thread list. */
export const useSidebarDisplay = () => useWindowDisplay("t3code:codedesk:sidebar-display");

const Fraction = Schema.Finite.check(
  Schema.isGreaterThanOrEqualTo(0),
  Schema.isLessThanOrEqualTo(1),
);
const WindowRect = Schema.NullOr(
  Schema.Struct({ x: Fraction, y: Fraction, width: Fraction, height: Fraction }),
);

/** Where a floating window was left, as fractions of the scene; null puts it at its default. */
export type SavedWindowRect = [FractionRect | null, (rect: FractionRect | null) => void];

const useWindowRect = (key: string): SavedWindowRect =>
  useLocalStorage<FractionRect | null, FractionRect | null>(key, null, WindowRect);

export const useThreadWindowRect = () => useWindowRect("t3code:codedesk:thread-window");

export const useSidebarWindowRect = () => useWindowRect("t3code:codedesk:sidebar-window");

const TOOLBAR_LAYOUT_KEY = "t3code:codedesk:toolbar-layout";
const ToolbarLayout = Schema.Record(
  Schema.String,
  Schema.Struct({
    x: Fraction,
    y: Fraction,
    scale: Schema.Finite.check(
      Schema.isBetween({ minimum: MIN_BLOCK_SCALE, maximum: MAX_BLOCK_SCALE }),
    ),
  }),
);
const NO_TOOLBAR_LAYOUT: Readonly<Record<string, BlockPlacement>> = {};

/** By block: where the user moved a toolbar block. A block not in it sits in the toolbar's row. */
export function useToolbarLayout(): Readonly<Record<string, BlockPlacement>> {
  return useLocalStorage(TOOLBAR_LAYOUT_KEY, NO_TOOLBAR_LAYOUT, ToolbarLayout)[0];
}

/** Moves a block, or with null puts it back in the toolbar's row. */
export function placeToolbarBlock(id: ToolbarBlockId, placement: BlockPlacement | null): void {
  writeLocalStorageValue(
    TOOLBAR_LAYOUT_KEY,
    (all) => {
      const { [id]: _previous, ...others } = all;
      return placement ? { ...others, [id]: placement } : others;
    },
    NO_TOOLBAR_LAYOUT,
    ToolbarLayout,
  );
}

/** Puts every toolbar block back in the toolbar's row, at its own size. */
export function resetToolbarLayout(): void {
  writeLocalStorageValue(TOOLBAR_LAYOUT_KEY, NO_TOOLBAR_LAYOUT, NO_TOOLBAR_LAYOUT, ToolbarLayout);
}
