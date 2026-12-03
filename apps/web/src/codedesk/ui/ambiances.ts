import type { useGT } from "gt-react";

/** An ambiance's name; an id without one shows as itself. */
export function ambianceLabel(gt: ReturnType<typeof useGT>, id: string): string {
  switch (id) {
    case "office":
      return gt({ context: "room ambiance" })`Office`;
    case "cafe":
      return gt`Bookshop café`;
    case "space":
      return gt`Space station`;
    case "tokyo":
      return gt`Neon Tokyo`;
    case "dungeon":
      return gt`Dungeon`;
    case "beach":
      return gt`Beach`;
    case "pirate":
      return gt`Pirate ship`;
    case "forest":
      return gt`Forest cabin`;
    case "cellar":
      return gt`Hacker cellar`;
    case "atelier":
      return gt`Creative studio`;
    default:
      return id;
  }
}
