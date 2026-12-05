// Ported from OpenSpace shared/look.ts (randomLook), src/design/people-palette.ts (the swatches)
// and src/room/chibi.ts (lookOfStranger), MIT, see ../NOTICE.
import {
  BEARD_STYLES,
  BOTTOMS,
  EYE_STYLES,
  GEAR,
  GEAR_SLOTS,
  HAIR_STYLES,
  HATS,
  SHOES,
  TOPS,
  WARDROBE_HAIR,
  isCostumePiece,
  type GearSlot,
  type Look,
} from "@t3tools/contracts";

import { hashOf } from "./hash.ts";

/** Human skin tones, light to dark. */
export const SKIN_TONES = [
  "#ffe0c4",
  "#f6cfa3",
  "#f2c095",
  "#dea47c",
  "#c88a62",
  "#a8734f",
  "#8a5a3c",
  "#6b4429",
] as const;
/** Skins out of this world: green, blue, purple, grey, red, yellow, pink. */
export const FANCY_SKINS = [
  "#7fd36a",
  "#6aa8ff",
  "#b48cff",
  "#b8bcc6",
  "#e8645a",
  "#ffd84a",
  "#ff9ccf",
] as const;
/** Natural colours first (the first twelve), then dyed ones. */
export const HAIR_COLORS = [
  "#1d1b1f",
  "#3b2a20",
  "#5b3a22",
  "#77583a",
  "#a07a52",
  "#c46a2a",
  "#c9a268",
  "#e3c88d",
  "#f2ead2",
  "#b5462e",
  "#8f8f96",
  "#e9e9ee",
  "#ff8ab4",
  "#9a6ad8",
  "#5aa0ff",
  "#3fbfa0",
  "#5fbf7a",
] as const;
const NATURAL_HAIR_COLORS = HAIR_COLORS.slice(0, 12);
export const CLOTH_COLORS = [
  "#121316",
  "#2a2d36",
  "#4a4f5c",
  "#8b919c",
  "#d5d8de",
  "#f3f4f7",
  "#efe6d2",
  "#7d6a4f",
  "#76644a",
  "#9a6a40",
  "#7a2a3a",
  "#c94f4f",
  "#ff7a6b",
  "#e8833a",
  "#c9a227",
  "#e8c547",
  "#6b7a3a",
  "#5fae5f",
  "#1f6b4f",
  "#3f8f7f",
  "#2a8a9a",
  "#9fdccf",
  "#3d5a8a",
  "#4d8dff",
  "#1f2a4a",
  "#2c3a66",
  "#7a5cc4",
  "#b9a7e8",
  "#e86fa4",
  "#f2b5c8",
] as const;
export const GLASSES_COLORS = ["#121419", "#eef1f5", "#a8743a", "#c43c5a", "#4d8dff"] as const;

type WornGear = { [Slot in GearSlot]: Look[Slot] };

/** What a drawn look is dressed from by default; the rest of each list is dress-up, worn now and then. */
const EVERYDAY = {
  eyes: ["round", "wide", "sleepy", "lashes", "happy"],
  top: [
    "tshirt",
    "tank",
    "vneck",
    "polo",
    "shirt",
    "hoodie",
    "sweater",
    "jacket",
    "suit",
    "threePiece",
    "tracksuit",
    "dress",
    "bomber",
    "cardigan",
    "overalls",
    "jersey",
  ],
  bottom: ["pants", "shorts", "skirt", "tracksuit", "pleatedSkirt", "cargo", "joggers"],
  shoes: ["shoes", "sneakers", "boots", "heels", "sandals", "flipflops"],
  hat: ["cap", "beanie", "beret"],
} as const satisfies {
  [Trait in "eyes" | "top" | "bottom" | "shoes" | "hat"]: readonly Look[Trait][];
};

/** The pieces of a list that are neither everyday ones, nor a character's costume, nor nothing at all. */
const dressUp = <const T extends string>(list: readonly T[], everyday: readonly string[]) =>
  list.filter(
    (piece) =>
      !everyday.includes(piece) &&
      !isCostumePiece(piece) &&
      piece !== "none" &&
      piece !== "blanket",
  );
const DRESS_UP = {
  eyes: dressUp(EYE_STYLES, EVERYDAY.eyes),
  top: dressUp(TOPS, EVERYDAY.top),
  bottom: dressUp(BOTTOMS, EVERYDAY.bottom),
  shoes: dressUp(SHOES, EVERYDAY.shoes),
  hat: dressUp(HATS, EVERYDAY.hat),
};

/** Colours that go with any top: what trousers and shoes are drawn from, so an outfit never clashes. */
const BOTTOM_COLORS = [
  "#121316",
  "#2a2d36",
  "#4a4f5c",
  "#8b919c",
  "#efe6d2",
  "#7d6a4f",
  "#76644a",
  "#3d5a8a",
  "#1f2a4a",
  "#2c3a66",
] as const;
const SHOE_COLORS = ["#121316", "#2a2d36", "#f3f4f7", "#d5d8de", "#7d6a4f", "#9a6a40"] as const;
const ACCENT_COLORS = ["#f3f4f7", "#efe6d2", "#d5d8de", "#2a2d36", "#121316"] as const;

/** mulberry32: a PRNG in [0, 1) that replays the same numbers for the same seed. */
function seededRandom(seed: string): () => number {
  let state = hashOf(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const pickFrom =
  (random: () => number) =>
  <const T>(list: readonly T[]): T =>
    list[Math.floor(random() * list.length)] ?? (list[0] as T);

const exceptNone = <const T extends string>(list: readonly T[]) =>
  list.filter((value): value is Exclude<T, "none"> => value !== "none");

const NO_GEAR = Object.fromEntries(GEAR_SLOTS.map((slot) => [slot, "none"])) as WornGear;

/**
 * A whole look, the same for the same seed, drawn so it holds together: mostly natural skin and
 * hair, the beard the hair's colour, trousers and shoes in colours that go with any top, and at
 * most one accessory. Dress-up pieces and out-of-this-world skins stay the exception.
 */
export function randomLook(seed: string): Look {
  const random = seededRandom(seed);
  const pick = pickFrom(random);
  const chance = (odds: number) => random() < odds;
  const dressedUp = chance(0.2);
  const piece = <const T>(everyday: readonly T[], fancy: readonly T[]): T =>
    pick(dressedUp && chance(0.6) ? fancy : everyday);
  const hairColor = pick(chance(0.75) ? NATURAL_HAIR_COLORS : HAIR_COLORS);
  const topColor = pick(CLOTH_COLORS);
  const eyewear = random();
  const hat = chance(0.3) ? piece(EVERYDAY.hat, DRESS_UP.hat) : "none";
  const gearSlot = pick(GEAR_SLOTS);
  const gear: WornGear = chance(0.15)
    ? { ...NO_GEAR, [gearSlot]: pick(exceptNone(GEAR[gearSlot])) }
    : NO_GEAR;
  return {
    skin: pick(chance(0.06) ? FANCY_SKINS : SKIN_TONES),
    eyes: pick(chance(0.75) ? EVERYDAY.eyes : DRESS_UP.eyes),
    hair: pick(HAIR_STYLES),
    hairColor,
    beard: chance(0.25) ? pick(exceptNone(BEARD_STYLES)) : "none",
    beardColor: hairColor,
    glasses: eyewear < 0.2 ? pick(GLASSES_COLORS) : null,
    sunglasses: eyewear >= 0.2 && eyewear < 0.27,
    headphones: hat === "none" && chance(0.12),
    hat,
    hatColor: chance(0.5) ? topColor : pick(BOTTOM_COLORS),
    top: piece(EVERYDAY.top, DRESS_UP.top),
    topColor,
    accentColor: pick(chance(0.7) ? ACCENT_COLORS : CLOTH_COLORS),
    bottom: piece(EVERYDAY.bottom, DRESS_UP.bottom),
    bottomColor: pick(BOTTOM_COLORS),
    shoes: piece(EVERYDAY.shoes, DRESS_UP.shoes),
    shoesColor: pick(SHOE_COLORS),
    watch: chance(0.4),
    backColor: pick(chance(0.5) ? ACCENT_COLORS : CLOTH_COLORS),
    ...gear,
  };
}

const WARDROBE_HAIR_SET: ReadonlySet<string> = new Set(WARDROBE_HAIR);
const STRANGER_HAIR = HAIR_STYLES.filter(
  (style) => style !== "pigtails" && style !== "mohawk" && !WARDROBE_HAIR_SET.has(style),
);
/**
 * The look of a thread no team member is free for, the same for the same thread: natural hair,
 * everyday clothes, now and then a cap or a beanie.
 */
export function strangerLook(threadKey: string): Look {
  const seed = hashOf(threadKey);
  const pick = <const T>(list: readonly T[], shift: number): T =>
    list[(seed >>> shift) % list.length] ?? (list[0] as T);
  const hairColor = pick(NATURAL_HAIR_COLORS, 6);
  return {
    skin: pick(SKIN_TONES, 3),
    eyes: pick(["round", "round", "wide", "sleepy", "lashes", "happy"], 29),
    hair: pick(STRANGER_HAIR, 0),
    hairColor,
    beard:
      seed % 3
        ? "none"
        : pick(
            exceptNone(BEARD_STYLES).filter((s) => s !== "long"),
            9,
          ),
    beardColor: hairColor,
    glasses: seed % 4 === 0 ? GLASSES_COLORS[0] : null,
    sunglasses: false,
    headphones: seed % 11 === 0,
    hat: seed % 7 === 0 ? pick(["cap", "beanie"], 25) : "none",
    hatColor: pick(CLOTH_COLORS, 27),
    top: pick(["tshirt", "vneck", "polo", "suit", "shirt", "hoodie", "sweater", "jacket"], 12),
    topColor: pick(CLOTH_COLORS, 14),
    accentColor: pick(CLOTH_COLORS, 18),
    bottom: seed % 5 === 0 ? "shorts" : "pants",
    bottomColor: pick(CLOTH_COLORS, 20),
    shoes: pick(["sneakers", "shoes", "boots"], 22),
    shoesColor: pick(CLOTH_COLORS, 23),
    watch: false,
    backColor: "#5fae5f",
    ...NO_GEAR,
  };
}
