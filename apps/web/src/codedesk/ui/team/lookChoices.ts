import { GEAR, type GearSlot, type Look } from "@t3tools/contracts";

import { GLASSES_COLORS } from "../../model/look";

export const GLASSES_CHOICES = ["none", "on", "sun"] as const;
export type GlassesChoice = (typeof GLASSES_CHOICES)[number];

export const glassesChoiceOf = (look: Look): GlassesChoice =>
  look.sunglasses ? "sun" : look.glasses ? "on" : "none";

/** Glasses put back on keep the frame colour they had; sunglasses have no frame to colour. */
export const wearGlasses = (look: Look, choice: GlassesChoice): Partial<Look> => ({
  sunglasses: choice === "sun",
  glasses: choice === "on" ? (look.glasses ?? GLASSES_COLORS[0]) : null,
});

/** Where a tile shows a piece: the square of the sprite it is worn on. */
export type BodyPart =
  | "hat"
  | "head"
  | "chest"
  | "legs"
  | "feet"
  | "wrist"
  | "waist"
  | "body"
  | "back";

type GearOption = (typeof GEAR)[GearSlot][number];
/** The accessories not shown on the head. */
const GEAR_PARTS: Partial<Record<GearOption, BodyPart>> = {
  swords: "waist",
  katana: "waist",
  lei: "chest",
  guitar: "chest",
  scarf: "chest",
  staff: "body",
  parrot: "body",
  cat: "body",
  lantern: "body",
  jetpack: "back",
  backpack: "back",
  backSword: "back",
  shell: "back",
  wings: "back",
  quiver: "back",
  shield: "back",
};

export const gearPart = (gear: GearOption): BodyPart => GEAR_PARTS[gear] ?? "head";
