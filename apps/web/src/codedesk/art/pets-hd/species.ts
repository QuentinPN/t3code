// Derived from OpenSpace shared/pets.ts (MIT, see ../../NOTICE): every pet the home can have, a
// cat's pattern, a dog's breed or a droid's model, and the colour each is drawn in.
import type { CodeDeskPet } from "@t3tools/contracts";

import { DROID_COLOURS, PET_PALETTE as C } from "./palette.ts";

/** The pets that have neither a pattern nor a breed, only a colour. */
const PLAIN_PET_KINDS = [
  "duck",
  "capybara",
  "axolotl",
  "rocky",
  "clawd",
  "fox",
  "redPanda",
  "rabbit",
  "hedgehog",
  "owl",
  "parrot",
  "penguin",
  "turtle",
  "crab",
  "octopus",
  "firefly",
  "ghostCat",
  "manekiNeko",
  "robotDog",
  "alien",
  "dragon",
  "slime",
  "golem",
] as const;
const CAT_PATTERNS = ["plain", "tabby", "calico", "tuxedo"] as const;
const DOG_BREEDS = [
  "labrador",
  "dalmatian",
  "husky",
  "shiba",
  "corgi",
  "dachshund",
  "pug",
] as const;
/** A dome on a barrel (an astromech), a square head on a barrel, or a ball under a dome. */
export const DROID_MODELS = ["dome", "square", "sphere"] as const;

export type PlainPetKind = (typeof PLAIN_PET_KINDS)[number];
export type CatPattern = (typeof CAT_PATTERNS)[number];
export type DogBreed = (typeof DOG_BREEDS)[number];
export type DroidModel = (typeof DROID_MODELS)[number];

type PetColors = CodeDeskPet["colors"];

export type PetChoice =
  | { readonly kind: "cat"; readonly variant: CatPattern; readonly colors?: PetColors }
  | { readonly kind: "dog"; readonly variant: DogBreed; readonly colors?: PetColors }
  | { readonly kind: "droid"; readonly variant: DroidModel; readonly colors?: PetColors }
  | { readonly kind: PlainPetKind; readonly colors?: PetColors };

const oneOf = <T extends string>(list: readonly T[], value: string | undefined): value is T =>
  list.some((item) => item === value);

/** The pet drawn for a stored one: one this version does not draw falls back to its first variant, or a cat. */
export function petChoiceOf({ species, variant, colors }: CodeDeskPet): PetChoice {
  const painted = colors ? { colors } : {};
  if (species === "cat") {
    return { kind: "cat", variant: oneOf(CAT_PATTERNS, variant) ? variant : "plain", ...painted };
  }
  if (species === "dog") {
    return { kind: "dog", variant: oneOf(DOG_BREEDS, variant) ? variant : "labrador", ...painted };
  }
  if (species === "droid") {
    return { kind: "droid", variant: oneOf(DROID_MODELS, variant) ? variant : "dome", ...painted };
  }
  if (oneOf(PLAIN_PET_KINDS, species)) return { kind: species, ...painted };
  return { kind: "cat", variant: "plain" };
}

/** Every pet the user can pick, in its own colours. */
export const PET_CHOICES: readonly PetChoice[] = [
  ...CAT_PATTERNS.map((variant) => ({ kind: "cat", variant }) as const),
  ...DOG_BREEDS.map((variant) => ({ kind: "dog", variant }) as const),
  ...DROID_MODELS.map((variant) => ({ kind: "droid", variant }) as const),
  ...PLAIN_PET_KINDS.map((kind) => ({ kind })),
];

/** A pet's species and variant, the same for the same pet whatever its colours. */
export const choiceKey = (choice: PetChoice) =>
  "variant" in choice ? `${choice.kind}:${choice.variant}` : choice.kind;

/** The fur a pet is drawn in: the one the user picked, else its pattern's, breed's or kind's. */
export function furOf(choice: PetChoice): string {
  if (choice.colors?.fur) return choice.colors.fur;
  switch (choice.kind) {
    case "cat":
      return C.cats[choice.variant];
    case "dog":
      return C.dogs[choice.variant];
    case "droid":
      return DROID_COLOURS[choice.variant];
    default:
      return C.species[choice.kind];
  }
}
