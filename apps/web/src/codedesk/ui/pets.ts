import type { useGT } from "gt-react";

import type { PetChoice } from "../art/pets-hd/species";

type Gt = ReturnType<typeof useGT>;

/** A pet's name for its species, pattern, breed or model. */
export function petLabel(gt: Gt, choice: PetChoice): string {
  switch (choice.kind) {
    case "cat":
      switch (choice.variant) {
        case "plain":
          return gt`Cat`;
        case "tabby":
          return gt`Tabby cat`;
        case "calico":
          return gt`Calico cat`;
        case "tuxedo":
          return gt`Tuxedo cat`;
      }
    case "dog":
      switch (choice.variant) {
        case "labrador":
          return gt`Labrador`;
        case "dalmatian":
          return gt`Dalmatian`;
        case "husky":
          return gt`Husky`;
        case "shiba":
          return gt`Shiba`;
        case "corgi":
          return gt`Corgi`;
        case "dachshund":
          return gt`Dachshund`;
        case "pug":
          return gt`Pug`;
      }
    case "droid":
      switch (choice.variant) {
        case "dome":
          return gt`Dome droid`;
        case "square":
          return gt`Square droid`;
        case "sphere":
          return gt`Ball droid`;
      }
    case "duck":
      return gt`Rubber duck`;
    case "capybara":
      return gt`Capybara`;
    case "axolotl":
      return gt`Axolotl`;
    case "rocky":
      return gt({ context: "the rock-shelled alien pet" })`Rocky`;
    case "clawd":
      return gt({ context: "the clay-orange mascot pet" })`Clawd`;
    case "fox":
      return gt`Fox`;
    case "redPanda":
      return gt`Red panda`;
    case "rabbit":
      return gt`Rabbit`;
    case "hedgehog":
      return gt`Hedgehog`;
    case "owl":
      return gt`Owl`;
    case "parrot":
      return gt`Parrot`;
    case "penguin":
      return gt`Penguin`;
    case "turtle":
      return gt`Turtle`;
    case "crab":
      return gt`Crab`;
    case "octopus":
      return gt`Octopus`;
    case "firefly":
      return gt`Firefly`;
    case "ghostCat":
      return gt`Ghost cat`;
    case "manekiNeko":
      return gt`Maneki-neko`;
    case "robotDog":
      return gt`Robot dog`;
    case "alien":
      return gt`Alien`;
    case "dragon":
      return gt`Dragon`;
    case "slime":
      return gt`Slime`;
    case "golem":
      return gt`Golem`;
  }
}

/** A home's name; an id without one shows as itself. */
export function homeLabel(gt: Gt, id: string): string {
  switch (id) {
    case "studio":
      return gt({ context: "a home" })`Studio`;
    case "loft":
      return gt({ context: "a home" })`Loft`;
    case "chalet":
      return gt({ context: "a home" })`Chalet`;
    case "japonais":
      return gt`Japanese flat`;
    default:
      return id;
  }
}
