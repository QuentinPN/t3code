import type { useGT } from "gt-react";

import type { Festival } from "../model/festivals";

export function festivalLabel(gt: ReturnType<typeof useGT>, festival: Festival): string {
  switch (festival) {
    case "newYear":
      return gt`New Year`;
    case "epiphany":
      return gt`Epiphany`;
    case "chineseNewYear":
      return gt`Lunar New Year`;
    case "candlemas":
      return gt`Candlemas`;
    case "valentine":
      return gt`Valentine's Day`;
    case "songkran":
      return gt`Songkran`;
    case "easter":
      return gt`Easter`;
    case "mayDay":
      return gt`May Day`;
    case "music":
      return gt`Music Day`;
    case "bastille":
      return gt`Bastille Day`;
    case "summer":
      return gt`Summer holidays`;
    case "birthday":
      return gt`Birthday`;
    case "halloween":
      return gt`Halloween`;
    case "christmas":
      return gt`Christmas`;
  }
}
