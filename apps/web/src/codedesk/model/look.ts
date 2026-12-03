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

/**
 * A whole look, every trait drawn on its own from what the editor offers, the same for the same
 * seed. Optional pieces (hat, accessories, beard, glasses) often stay off so looks stay varied.
 */
export function randomLook(seed: string): Look {
  const random = seededRandom(seed);
  const pick = pickFrom(random);
  const maybe = <T>(chance: number, value: () => T, otherwise: T): T =>
    random() < chance ? value() : otherwise;
  const glasses = random();
  const gear = Object.fromEntries(
    GEAR_SLOTS.map((slot) => [slot, maybe(0.12, () => pick(exceptNone(GEAR[slot])), "none")]),
  ) as WornGear;
  return {
    skin: pick([...SKIN_TONES, ...FANCY_SKINS]),
    eyes: pick(EYE_STYLES),
    hair: pick(HAIR_STYLES),
    hairColor: pick(HAIR_COLORS),
    beard: maybe(0.35, () => pick(exceptNone(BEARD_STYLES)), "none"),
    beardColor: pick(HAIR_COLORS),
    glasses: glasses < 0.25 ? pick(GLASSES_COLORS) : null,
    sunglasses: glasses >= 0.25 && glasses < 0.4,
    headphones: random() < 0.2,
    hat: maybe(0.45, () => pick(exceptNone(HATS)), "none"),
    hatColor: pick(CLOTH_COLORS),
    top: pick(exceptNone(TOPS)),
    topColor: pick(CLOTH_COLORS),
    accentColor: pick(CLOTH_COLORS),
    bottom: pick(BOTTOMS),
    bottomColor: pick(CLOTH_COLORS),
    shoes: pick(SHOES),
    shoesColor: pick(CLOTH_COLORS),
    watch: random() < 0.4,
    backColor: pick(CLOTH_COLORS),
    ...gear,
  };
}

const WARDROBE_HAIR_SET: ReadonlySet<string> = new Set(WARDROBE_HAIR);
const STRANGER_HAIR = HAIR_STYLES.filter(
  (style) => style !== "pigtails" && style !== "mohawk" && !WARDROBE_HAIR_SET.has(style),
);
const NO_GEAR = Object.fromEntries(GEAR_SLOTS.map((slot) => [slot, "none"])) as WornGear;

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
