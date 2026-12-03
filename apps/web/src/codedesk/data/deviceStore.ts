import * as Schema from "effect/Schema";

import { useLocalStorage, writeLocalStorageValue } from "../../hooks/useLocalStorage";
import type { ChosenSeat } from "../model/office";

// What CodeDesk keeps on this device only: which rooms show and where characters were dragged.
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
