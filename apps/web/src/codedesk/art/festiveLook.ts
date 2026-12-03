// Derived from OpenSpace src/room/outfits.ts (MIT, see ../NOTICE): what people wear for a
// festival over their look. `guest`: the day is for them (a party hat on their birthday, a crown
// at Epiphany).
import type { Look } from "@t3tools/contracts";

import type { FestiveDay, Festival } from "../model/festivals.ts";
import { hashOf } from "../model/hash.ts";
import { HEADWEAR_COLORS } from "./people-hd/palette.ts";

function outfitOf(look: Look, festival: Festival, guest: boolean): Partial<Look> | null {
  switch (festival) {
    case "christmas":
      return { hat: "santa" };
    case "newYear":
      return { hat: "gold" };
    case "easter":
      return { hat: "bunny" };
    case "bastille":
      return { hat: "beret", hatColor: HEADWEAR_COLORS.beret };
    case "music":
      return { headphones: true };
    case "summer":
    case "songkran":
      return { sunglasses: true };
    case "epiphany":
      return guest ? { hat: "crown" } : null;
    case "birthday": {
      const { balloons } = HEADWEAR_COLORS;
      const colour = balloons[hashOf(look.topColor + look.hairColor) % balloons.length];
      return guest ? { hat: "party", hatColor: colour ?? look.hatColor } : null;
    }
    default:
      return null;
  }
}

/** Per look and festival, as worn by a guest and by everyone else: the sprite cache keys on it. */
const dressed = new WeakMap<Look, Map<Festival, [Look | undefined, Look | undefined]>>();

/** A look as worn on a festival: the same object each time, the look itself when nothing changes. */
export function festiveLook(look: Look, festival: Festival | null, guest: boolean): Look {
  if (festival === null) return look;
  let byFestival = dressed.get(look);
  if (!byFestival) {
    byFestival = new Map();
    dressed.set(look, byFestival);
  }
  let worn = byFestival.get(festival);
  if (!worn) {
    worn = [undefined, undefined];
    byFestival.set(festival, worn);
  }
  const index = guest ? 1 : 0;
  let found = worn[index];
  if (!found) {
    const outfit = outfitOf(look, festival, guest);
    found = outfit ? { ...look, ...outfit } : look;
    worn[index] = found;
  }
  return found;
}

/** A character's or member's look as worn on the day. */
export const wornLook = (
  who: { readonly look: Look; readonly memberId?: string },
  day: FestiveDay,
): Look =>
  festiveLook(who.look, day.festival, who.memberId !== undefined && day.guests.has(who.memberId));
