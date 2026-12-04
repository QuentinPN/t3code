// Derived from OpenSpace src/design/room-palette.ts (ROOM_PALETTE.pet, PET_HD_PALETTE) and
// src/design/people-palette.ts (DROID_PARTS, DROID_COLORS) (MIT, see ../../NOTICE).
import { OUTLINE } from "../people-hd/palette.ts";

export const PET_PALETTE = {
  heart: "#ff6b9a",
  bubble: "#ffffff",
  bubbleInk: "#1b1b22",
  nose: "#e86f8a",
  earInside: "#f2a0b0",
  tongue: "#ff7a8a",
  black: "#1b1b22",
  white: "#f4f4f6",
  collar: "#d8343f",
  tag: "#f2c14e",
  beak: "#ff9a2a",
  citrus: "#ffb02e",
  leaf: "#3f9a4a",
  gills: "#e8608a",
  /** Each cat pattern's fur before the user picks another; the patches of a calico. */
  cats: {
    plain: "#e08a3c",
    tabby: "#9a7a52",
    calico: "#f4efe6",
    tuxedo: "#26262d",
    eyes: "#3f9a4a",
    patchA: "#e08a3c",
    patchB: "#2a2a33",
  },
  /** Each breed's fur before the user picks another. */
  dogs: {
    labrador: "#e3b56a",
    dalmatian: "#f4f4f6",
    husky: "#7d8696",
    shiba: "#d9813a",
    corgi: "#e0903f",
    dachshund: "#8a4a26",
    pug: "#e3c89a",
  },
  /** Each other species' own colour before the user picks another. */
  species: {
    duck: "#ffd84a",
    capybara: "#9a6a3c",
    axolotl: "#ffb3c8",
    rocky: "#8a5a2c",
    clawd: "#d97757",
    robotDog: "#a9b4c6",
    alien: "#7fd36a",
    dragon: "#4fae6a",
    ghostCat: "#e4e8fb",
    parrot: "#e8443a",
    crab: "#e8604a",
    turtle: "#7a8a3a",
    owl: "#9a7a52",
    fox: "#e0702a",
    redPanda: "#c4502a",
    slime: "#6aa8ff",
    octopus: "#e86a8a",
    manekiNeko: "#f4f4f6",
    golem: "#8b919c",
    firefly: "#e8f56a",
    penguin: "#2a2d36",
    rabbit: "#c9a07a",
    hedgehog: "#8a5a3a",
  },
  /** What the later pets wear whatever their colour: a robot's visor, a dragon's belly… */
  robotEye: "#5ff0ff",
  alienTip: "#ff8ab4",
  dragonBelly: "#f2d48a",
  flame: "#ff8a3d",
  flameCore: "#ffe27a",
  ghostEyes: "#7fe8ff",
  parrotWing: "#3a7ae0",
  parrotBand: "#f2c14e",
  parrotBeak: "#e8e2d0",
  parrotFeet: "#8b919c",
  turtleSkin: "#9ac46a",
  turtleRim: "#e3c89a",
  owlEyes: "#f2c14e",
  owlBeak: "#e3a04a",
  pandaDark: "#3a2620",
  manekiPatch: "#e08a3c",
  coin: "#f2c14e",
  golemGlow: "#7fe8ff",
  fireflyBody: "#3a3540",
  fireflyWing: "#cfe3f2",
  hedgehogFace: "#e8cfa8",
} as const;

export const PET_HD_PALETTE = {
  outline: OUTLINE,
  warmLight: "#fff4dc",
  warmShade: "#8c4a36",
  glint: "#ffffff",
  eye: "#3b2620",
  blush: "#f7909a",
  mouth: "#a8433f",
  tongue: "#f2707e",
  nose: "#e8798d",
  earInside: "#f7a8b6",
  cream: "#fff6e8",
} as const;

/** A droid's white plates and their shade, its lens, its eye's light, its wheels. */
export const DROID_PARTS = {
  white: "#eef1f5",
  shade: "#a9b2c1",
  dark: "#4a5262",
  lens: "#151b26",
  eye: "#ff5a5a",
  glint: "#ffffff",
  wheel: "#2c313c",
} as const;

/** Each droid model's own panel colour: an astromech's blue, a ball's orange. */
export const DROID_COLOURS = { dome: "#3d7bd9", square: "#3d7bd9", sphere: "#e8742c" } as const;
