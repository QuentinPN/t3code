// Ported from OpenSpace src/room/hd/body.ts (MIT, see ../../NOTICE): legs, shoes, hips, torso and
// arms, every top, bottom and pair of shoes. The torso is x 8-15 from row 19, the arms x 5-6 and
// 17-18, the legs x 8-10 and 13-15, the soles on row 35; seated, the lap on rows 28-30.
import type { Look } from "@t3tools/contracts";

import {
  COSTUME_COLORS as C,
  HD_INK,
  OUTLINE,
  PEOPLE_INK as INK,
  WARDROBE_COLORS as W,
} from "./palette.ts";
import {
  HEAD_LIFT,
  LEG_WIDTH,
  ball,
  band,
  hdTones,
  type Arm,
  type Art,
  type Body,
  type Leg,
  type Tones,
} from "./kit.ts";

type Cut = "pants" | "shorts" | "skirt" | "wide" | "none";

/** What is worn on the hips and the legs: its cut, its cloth, what it adds over the legs. */
interface Bottom {
  cut: Cut;
  cloth: Tones;
  detail?: (b: Body, cloth: Tones) => void;
}

/** The bottom as worn: a dress or a blanket stands for it, dungarees bring trousers in the top's colour. */
function bottomOf(look: Look): Bottom {
  const cloth = hdTones(look.bottomColor);
  if (look.top === "dress") return { cut: "none", cloth };
  if (look.top === "overalls") return { cut: "pants", cloth: hdTones(look.topColor) };
  switch (look.bottom) {
    case "pants":
      return { cut: "pants", cloth, detail: (b, tones) => seams(b, tones) };
    case "shorts":
      return { cut: "shorts", cloth };
    case "skirt":
      return { cut: "skirt", cloth };
    case "tracksuit":
      return { cut: "pants", cloth, detail: (b) => stripe(b, look.accentColor) };
    case "narutoPants":
      return {
        cut: "pants",
        cloth: hdTones(C.orange),
        detail: (b) => {
          wraps(b, C.bandage);
          thighBand(b, C.band);
        },
      };
    case "zoroPants":
      return { cut: "pants", cloth: hdTones(C.trousers) };
    case "luffyShorts":
      return { cut: "shorts", cloth: hdTones(C.shorts), detail: (b) => cuffs(b, C.cuff) };
    case "sanjiPants":
      return {
        cut: "pants",
        cloth: hdTones(C.suit),
        detail: (b) => crease(b, hdTones(C.suit).light),
      };
    case "kakashiPants":
      return {
        cut: "pants",
        cloth: hdTones(C.navy),
        detail: (b) => {
          wraps(b, C.bandage);
          thighBand(b, C.bandage);
        },
      };
    case "hakama":
      return { cut: "wide", cloth, detail: (b, tones) => pleats(b, tones) };
    case "pleatedSkirt":
      return { cut: "skirt", cloth, detail: (b, tones) => skirtPleats(b, tones) };
    case "cargo":
      return { cut: "pants", cloth, detail: (b, tones) => pockets(b, tones) };
    case "swimShorts":
      return {
        cut: "shorts",
        cloth,
        detail: (b) => {
          stripe(b, W.white, true);
          if (b.front && !b.sit)
            b.art.points(
              [
                [12, 28],
                [12, 29],
              ],
              W.white,
            );
        },
      };
    case "greaves":
      return { cut: "pants", cloth: hdTones(W.steel), detail: (b) => kneePlates(b) };
    case "kilt":
      return { cut: "skirt", cloth, detail: (b, tones) => tartan(b, tones) };
    case "joggers":
      return {
        cut: "pants",
        cloth,
        detail: (b) => {
          stripe(b, b.worn.accentColor);
          wraps(b, b.worn.accentColor);
        },
      };
  }
}

/** The first row of the legs under the hips: under the lap when seated. */
const legsFrom = (b: Body) => (b.sit ? 31 : 29);
/** The column of a leg on the outside of the body, and the one against the other leg. */
const outer = (leg: Leg) => (leg.side ? leg.x + LEG_WIDTH - 1 : leg.x);
const inner = (leg: Leg) => (leg.side ? leg.x : leg.x + LEG_WIDTH - 1);
/** Where shorts end: above the knee. */
const SHORTS_HEM = 30;

/** A stripe down the outer side of each leg (and of the lap, seated). */
function stripe(b: Body, colour: string, short = false) {
  if (b.sit) {
    b.art.rect(8, 29, b.front ? 10 : 8, 1, colour);
    return;
  }
  for (const leg of b.legs)
    for (let row = 28; row <= (short ? SHORTS_HEM : leg.last); row++)
      b.art.set(outer(leg), row, colour);
}
/** Bandage or cuffs round the ankles. */
function wraps(b: Body, colour: string) {
  for (const leg of b.legs) b.art.rect(leg.x, leg.last, LEG_WIDTH, 1, colour);
}
function thighBand(b: Body, colour: string) {
  const near = b.legs[0];
  if (!b.sit && b.front && near) b.art.rect(near.x, 30, LEG_WIDTH, 1, colour);
}
function cuffs(b: Body, colour: string) {
  if (b.sit) {
    b.art.rect(8, 30, b.front ? 10 : 8, 1, colour);
    return;
  }
  for (const leg of b.legs) b.art.rect(leg.x, SHORTS_HEM, LEG_WIDTH, 1, colour);
}
function crease(b: Body, colour: string) {
  if (!b.sit)
    for (const leg of b.legs)
      for (let row = 30; row < leg.last; row++) b.art.set(leg.x + 1, row, colour);
}
function pleats(b: Body, tones: Tones) {
  if (b.sit) {
    for (const x of [10, 13, 16]) b.art.rect(x, 28, 1, 3, tones.dark);
    return;
  }
  for (const leg of b.legs)
    for (let row = 30; row <= leg.last; row++) {
      b.art.set(leg.x, row, tones.dark);
      b.art.set(leg.x + 2, row, tones.dark);
    }
  if (b.front) b.art.rect(10, 28, 4, 1, tones.light);
}
function skirtPleats(b: Body, tones: Tones) {
  for (let row = 28; row <= 30; row++)
    for (let x = 5; x <= 18; x++)
      if (
        b.art.get(x, row) &&
        (x + (row > 28 ? 0 : 1)) % 2 === 0 &&
        b.art.get(x, row) !== b.skin.base
      )
        b.art.set(x, row, x > 14 ? tones.dark : tones.shade, [
          tones.light,
          tones.base,
          tones.shade,
        ]);
}
/** A flapped pocket on the outside of each thigh, standing proud of the leg. */
function pockets(b: Body, tones: Tones) {
  if (b.sit) {
    b.art.rect(8, 28, 2, 2, tones.shade);
    b.art.set(8, 28, tones.light);
    return;
  }
  for (const leg of b.legs) {
    const x = leg.side ? outer(leg) : outer(leg) - 1;
    b.art.rect(x, 29, 2, 2, leg.side ? tones.dark : tones.shade);
    b.art.rect(x, 29, 2, 1, tones.light);
  }
}
function kneePlates(b: Body) {
  if (b.sit) {
    b.art.rect(9, 29, 2, 1, W.steelLight);
    b.art.rect(14, 29, 2, 1, W.steelLight);
    return;
  }
  for (const leg of b.legs) {
    b.art.rect(leg.x, 29, LEG_WIDTH, 1, W.steelLight);
    b.art.rect(leg.x, 30, LEG_WIDTH, 1, W.steelDark);
    b.art.set(leg.x + 1, 29, W.rivet);
    b.art.set(inner(leg), leg.last, W.steelDark);
  }
}
function tartan(b: Body, tones: Tones) {
  for (let row = 28; row <= 30; row++)
    for (let x = 5; x <= 18; x++) {
      if (
        !b.art.get(x, row) ||
        b.art.get(x, row) === b.skin.base ||
        b.art.get(x, row) === b.skin.light
      )
        continue;
      if (x % 3 === 0) b.art.set(x, row, tones.dark);
      else if (row === 29) b.art.set(x, row, tones.light);
    }
  if (b.front && !b.sit) {
    b.art.rect(11, 28, 2, 2, W.sporran);
    b.art.set(11, 29, W.white);
  }
  if (!b.sit) for (const leg of b.legs) b.art.rect(leg.x, leg.last, LEG_WIDTH, 1, W.sock);
}
/** Jeans' seams: a fly, a back pocket each side, the hems turned up. */
function seams(b: Body, tones: Tones) {
  if (b.sit) return;
  if (b.front) b.art.rect(12, 28, 1, 2, tones.shade);
  else
    b.art.points(
      [
        [9, 29],
        [14, 29],
      ],
      tones.shade,
    );
  for (const leg of b.legs) b.art.rect(leg.x, leg.last, LEG_WIDTH, 1, tones.light);
}

/** The legs, the hips and the lap: the cloth of the bottom, bare skin where it ends. */
export function paintLegs(b: Body) {
  const { art, skin } = b;
  const bottom = bottomOf(b.look);
  const { cut, cloth } = bottom;
  const covered = (row: number) =>
    cut === "pants" || cut === "wide" || (cut === "shorts" && !b.sit && row <= SHORTS_HEM);
  for (const leg of b.legs) {
    for (let row = legsFrom(b); row <= leg.last; row++) {
      const tones = covered(row) ? cloth : skin;
      art.rect(leg.x, row, LEG_WIDTH, 1, tones.base);
      art.set(outer(leg), row, leg.side ? tones.shade : tones.light);
      if (cut === "wide" && !b.sit)
        art.set(leg.side ? leg.x + LEG_WIDTH : leg.x - 1, row, leg.side ? cloth.shade : cloth.base);
    }
    if (cut === "shorts" && !b.sit) art.rect(leg.x, SHORTS_HEM, LEG_WIDTH, 1, cloth.shade);
  }
  // the hips go up and down with the upper body
  art.dy = b.bob;
  if (b.sit) {
    // the lap: towards us from the front, the thighs flat on the seat from behind
    const [from, width] = b.front ? [8, 10] : [8, 8];
    const tones = cut === "none" || cut === "skirt" ? cloth : cloth;
    if (cut === "none") {
      /* the dress draws the lap */
    } else {
      art.rect(from, 28, width, 2, tones.base);
      art.rect(from, 30, width, 1, tones.shade);
      art.set(from, 28, tones.light);
      art.set(from, 29, tones.light);
      if (b.front) art.set(13, 29, tones.shade);
      if (cut === "shorts" && b.front) art.rect(from, 30, width, 1, skin.base);
      if (cut === "skirt") {
        art.rect(from - 1, 30, width + 2, 1, cloth.shade);
        art.set(from - 1, 30, cloth.base);
      }
    }
  } else if (cut !== "none") {
    // the hips, the crotch between the legs
    art.rect(8, 28, 8, 3, cloth.base);
    for (let row = 28; row <= 30; row++) {
      art.set(8, row, cloth.light);
      art.set(15, row, cloth.shade);
    }
    if (cut === "skirt") {
      band(
        art,
        28,
        30,
        (row) =>
          [
            [8, 16],
            [7, 17],
            [6, 18],
          ][row - 28] as [number, number],
        (x, row) =>
          row === 30 ? cloth.shade : x < 8 ? cloth.light : x > 15 ? cloth.shade : cloth.base,
      );
      art.points(
        [
          [10, 29],
          [13, 29],
        ],
        cloth.shade,
      );
    } else {
      art.set(11, 30, null);
      art.set(12, 30, null);
      art.set(11, 29, cloth.shade);
    }
    if (cut === "wide") {
      art.rect(7, 28, 10, 1, cloth.base);
      art.set(7, 28, cloth.light);
    }
  }
  bottom.detail?.(b, cloth);
  art.dy = 0;
}

/**
 * One shoe on the foot of `leg`: 3 rows from shoeY, the ankle under the leg and the foot a column
 * longer, towards us from the front.
 */
function paintShoe(b: Body, leg: Leg) {
  const { art, skin, look } = b;
  const x = leg.shoeX,
    y = leg.shoeY,
    front = b.front;
  const own = hdTones(look.shoesColor);
  const toe = front ? x + 3 : x,
    heel = front ? x : x + 3;
  /** The shape of every shoe: the ankle, the foot, the sole. */
  const shoe = (upper: Tones, sole: string) => {
    art.rect(x, y, LEG_WIDTH, 1, upper.base);
    art.rect(x, y + 1, 4, 1, upper.base);
    art.rect(x, y + 2, 4, 1, sole);
    art.set(x, y, upper.light);
    art.set(toe, y + 1, upper.light);
    art.set(x + 2, y, upper.shade);
  };
  /** A bare foot, its toes lit; what is worn on it is drawn over. */
  const bare = () => shoe(skin, skin.shade);
  const shaft = (tones: Tones, rows: number) => {
    for (let row = 1; row <= rows; row++) {
      art.rect(leg.x, y - row, LEG_WIDTH, 1, tones.base);
      art.set(leg.x, y - row, tones.light);
      art.set(leg.x + 2, y - row, tones.shade);
    }
  };
  switch (look.shoes) {
    // polished leather: a shine on the toe cap, a low heel under a darker counter
    case "shoes":
      shoe(own, own.dark);
      art.set(toe, y + 1, hdTones(own.light).light);
      art.set(heel, y + 1, own.shade);
      art.set(heel, y + 2, OUTLINE);
      art.set(front ? x + 1 : x + 2, y + 2, own.shade);
      break;
    // a white toe cap and a thick white sole, the laces on the instep
    case "sneakers":
      shoe(own, HD_INK.sole);
      art.set(toe, y + 1, HD_INK.sole);
      art.set(x + 1, y, HD_INK.sole);
      art.set(front ? x + 1 : x + 2, y + 1, own.light);
      art.set(heel, y + 2, INK.sole);
      break;
    case "boots":
      shaft(own, 2);
      art.rect(leg.x, y - 2, LEG_WIDTH, 1, own.light);
      shoe(own, own.dark);
      break;
    // the instep bare, a pointed toe, a thin heel with the arch open under it
    case "heels":
      art.rect(x, y, LEG_WIDTH, 1, skin.base);
      art.set(heel, y, own.base);
      art.rect(x, y + 1, 4, 1, own.base);
      art.set(toe, y + 1, own.light);
      art.set(heel, y + 2, own.dark);
      art.rect(front ? x + 2 : x, y + 2, 2, 1, own.shade);
      break;
    // an ankle strap and one over the toes, on a thick sole
    case "sandals":
      bare();
      art.rect(x, y, LEG_WIDTH, 1, own.base);
      art.set(x + 1, y, own.light);
      art.rect(front ? x + 2 : x, y + 1, 2, 1, own.base);
      art.rect(x, y + 2, 4, 1, own.dark);
      break;
    case "flipflops":
      bare();
      art.set(front ? x + 2 : x + 1, y + 1, own.base);
      art.set(front ? x + 1 : x + 2, y, own.base);
      art.rect(x, y + 2, 4, 1, own.base);
      break;
    // no sole under it: the foot is the last row, the toes parted
    case "barefoot":
      art.rect(x, y, LEG_WIDTH, 2, skin.base);
      art.rect(x, y, 1, 2, skin.light);
      art.rect(x + 2, y, 1, 2, skin.shade);
      art.rect(x, y + 2, 4, 1, skin.base);
      art.set(toe, y + 2, skin.light);
      art.set(front ? x + 2 : x + 1, y + 2, skin.shade);
      art.set(heel, y + 2, skin.shade);
      break;
    case "narutoSandals":
    case "kakashiSandals": {
      const sandal = hdTones(look.shoes === "narutoSandals" ? C.sandal : C.kakashiSandal);
      shoe(sandal, sandal.dark);
      art.rect(leg.x, y - 1, LEG_WIDTH, 1, sandal.light);
      art.set(toe, y + 1, skin.base);
      art.set(front ? x + 2 : x + 1, y + 1, skin.light);
      break;
    }
    case "zoroBoots": {
      const boot = hdTones(C.boots);
      shaft(boot, 3);
      shoe(boot, boot.dark);
      art.rect(leg.x, y - 3, LEG_WIDTH, 1, boot.light);
      break;
    }
    case "luffySandals":
      bare();
      art.rect(x, y, LEG_WIDTH, 1, C.strap);
      art.set(front ? x + 2 : x + 1, y + 1, C.strap);
      art.rect(x, y + 2, 4, 1, C.sole);
      break;
    case "sanjiShoes":
      shoe(hdTones(C.shoe), OUTLINE);
      art.set(toe, y + 1, C.shine);
      art.set(x, y, C.shine);
      break;
    // a wooden board on two teeth, a strap between the toes
    case "geta":
      art.rect(x, y, LEG_WIDTH, 1, skin.base);
      art.set(front ? x + 2 : x, y, W.strap);
      art.rect(x, y + 1, 4, 1, W.wood);
      art.set(toe, y + 1, hdTones(W.wood).light);
      art.set(x, y + 2, W.woodDark);
      art.set(x + 3, y + 2, W.woodDark);
      break;
    case "pirateBoots":
      shaft(own, 3);
      art.rect(leg.x - 1, y - 3, LEG_WIDTH + 2, 1, own.light);
      art.set(leg.x + LEG_WIDTH, y - 3, own.base);
      shoe(own, own.dark);
      art.set(leg.x + 1, y, W.gold);
      break;
    case "spaceBoots":
      shaft(own, 1);
      art.rect(leg.x - 1, y - 1, LEG_WIDTH + 2, 1, W.steel);
      art.set(leg.x - 1, y - 1, W.steelLight);
      shoe(own, W.whiteShade);
      art.rect(front ? x : x - 1, y + 1, 5, 2, own.base);
      art.rect(front ? x : x - 1, y + 2, 5, 1, W.whiteShade);
      art.set(front ? x + 4 : x - 1, y + 1, own.light);
      break;
    // carved from one block: a round toe turned up
    case "clogs":
      shoe(own, own.shade);
      art.set(front ? x + 4 : x - 1, y + 1, own.light);
      art.set(front ? x + 3 : x, y, own.base);
      break;
    case "rollerSkates":
      shaft(own, 1);
      shoe(own, W.steel);
      art.set(x + 1, y, W.white);
      art.set(x, y + 2, W.rubber);
      art.set(x + 3, y + 2, W.rubber);
      break;
    case "flippers":
      shoe(own, own.shade);
      art.rect(front ? x + 2 : x - 3, y + 2, 5, 1, own.light);
      art.rect(front ? x + 3 : x - 3, y + 1, 4, 1, own.base);
      art.set(front ? x + 6 : x - 3, y + 2, own.shade);
      break;
    case "sabatons":
      art.rect(leg.x, y - 1, LEG_WIDTH, 1, W.steelDark);
      shoe(hdTones(W.steel), W.steelDark);
      art.set(x + 1, y, W.steelLight);
      art.set(front ? x + 2 : x + 1, y + 1, W.steelDark);
      art.set(front ? x + 4 : x - 1, y + 2, W.steelDark);
      break;
  }
}

export function paintFeet(b: Body) {
  if (b.sit && !b.front) return;
  for (const leg of b.legs) paintShoe(b, leg);
}

/** What a top is made of: the cloth of the torso (null: bare), its sleeves' cloth and length, a cuff, what it adds. */
interface Top {
  cloth: Tones | null;
  sleeve: Tones | null;
  length: "none" | "short" | "long";
  cuff?: string;
  shoulders?: Tones;
  detail?: (b: Body) => void;
}

const SHORT = "short" as const,
  LONG = "long" as const,
  NONE = "none" as const;

function topOf(look: Look, b: Body): Top {
  const top = hdTones(look.topColor),
    accent = hdTones(look.accentColor),
    skin = b.skin;
  const { art } = b;
  const front = b.front;
  switch (look.top) {
    case "tshirt":
      return { cloth: top, sleeve: top, length: SHORT };
    case "tank":
      return {
        cloth: top,
        sleeve: null,
        length: NONE,
        shoulders: skin,
        detail: () => {
          // two straps over bare shoulders, a scooped neck from the front
          art.rect(8, 19, 8, 1, skin.base);
          art.set(15, 19, skin.shade);
          art.points(
            [
              [9, 19],
              [14, 19],
            ],
            top.base,
          );
          if (front) {
            art.rect(10, 20, 4, 1, skin.base);
            art.rect(11, 21, 2, 1, skin.shade);
          }
        },
      };
    case "vneck":
      return {
        cloth: top,
        sleeve: top,
        length: SHORT,
        detail: () => {
          if (!front) return;
          art.rect(10, 19, 4, 1, skin.base);
          art.rect(11, 20, 2, 2, skin.base);
          art.set(12, 22, skin.shade);
          art.points(
            [
              [10, 20],
              [13, 20],
              [10, 21],
              [13, 21],
              [11, 22],
            ],
            top.light,
          );
        },
      };
    case "polo":
      return {
        cloth: top,
        sleeve: top,
        length: SHORT,
        detail: () => {
          // a turned-down collar, a short buttoned placket, ribbed sleeve ends
          if (front) {
            art.rect(9, 19, 2, 1, top.light);
            art.rect(13, 19, 2, 1, top.light);
            art.points(
              [
                [10, 20],
                [13, 20],
              ],
              top.light,
            );
            art.rect(11, 19, 2, 1, skin.shade);
            art.rect(12, 20, 1, 3, top.dark);
            art.set(12, 21, INK.shirt);
          } else art.rect(9, 19, 6, 1, top.light);
          for (const arm of b.arms)
            if (!(b.raising && arm.side)) art.rect(arm.x, arm.from + 2, 2, 1, top.dark);
        },
      };
    case "shirt":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        cuff: top.light,
        detail: () => {
          // a pointed collar, buttoned all the way down
          if (front) {
            art.points(
              [
                [9, 19],
                [10, 19],
                [10, 20],
                [13, 19],
                [14, 19],
                [13, 20],
              ],
              top.light,
            );
            art.rect(11, 19, 2, 1, skin.shade);
            for (let row = 20; row <= 27; row++) art.set(12, row, top.shade);
            for (const row of [21, 23, 25]) art.set(12, row, INK.shirt);
          } else art.rect(9, 19, 6, 1, top.light);
        },
      };
    case "hoodie":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        cuff: top.shade,
        detail: () => {
          // the hood folded round the neck, its two strings, a pouch pocket
          if (front) {
            art.rect(8, 19, 8, 1, top.shade);
            art.rect(9, 20, 6, 1, top.shade);
            art.rect(10, 19, 4, 1, top.dark);
            art.points(
              [
                [10, 21],
                [10, 22],
                [13, 21],
                [13, 22],
              ],
              INK.shirt,
            );
            art.rect(9, 24, 6, 3, top.shade);
            art.rect(10, 24, 4, 1, top.base);
          } else {
            art.rect(8, 19, 8, 1, top.shade);
            art.rect(9, 20, 6, 3, top.shade);
            art.rect(10, 20, 4, 2, top.dark);
          }
          art.rect(8, 27, 8, 1, top.dark);
        },
      };
    case "sweater":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        cuff: top.shade,
        detail: () => {
          // a rolled collar, a knitted band across the chest, a ribbed hem
          art.rect(9, 19, 6, 2, top.light);
          art.rect(10, 20, 4, 1, top.base);
          for (let x = 8; x <= 15; x++) {
            art.set(x, 27, x % 2 ? top.shade : top.dark);
            art.set(x, x % 2 ? 23 : 24, top.light);
          }
        },
      };
    case "jacket":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        cuff: top.dark,
        detail: () => {
          // worn open over a shirt in the accent colour
          if (front) {
            art.rect(10, 19, 4, 9, accent.base);
            art.rect(10, 19, 1, 9, accent.light);
            art.rect(11, 19, 2, 1, accent.shade);
            art.rect(9, 19, 1, 9, top.dark);
            art.rect(14, 19, 1, 9, top.dark);
            art.points(
              [
                [9, 19],
                [9, 20],
                [14, 19],
                [14, 20],
              ],
              top.light,
            );
            art.set(8, 24, top.shade);
            art.set(15, 24, top.dark);
          } else {
            art.rect(9, 19, 6, 1, top.light);
            art.rect(11, 20, 1, 7, top.shade);
          }
        },
      };
    case "suit":
    case "threePiece":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        cuff: INK.shirt,
        detail: () => {
          if (!front) {
            art.rect(9, 19, 6, 1, INK.shirt);
            art.rect(11, 20, 1, 8, top.shade);
            return;
          }
          const vest = look.top === "threePiece";
          // a white shirt front between the lapels, the tie down it; a waistcoat buttoned over both
          art.rect(10, 19, 4, 5, INK.shirt);
          art.rect(13, 19, 1, 5, hdTones(INK.shirt).shade);
          art.rect(11, 22, 2, 2, top.base);
          if (vest) {
            art.rect(10, 22, 4, 5, top.dark);
            art.points(
              [
                [12, 23],
                [12, 25],
              ],
              top.light,
            );
          }
          const tie = vest ? accent : hdTones(top.dark);
          art.rect(11, 19, 2, 3, tie.base);
          art.set(12, 19, tie.shade);
          if (!vest) art.rect(11, 22, 2, 1, tie.shade);
          art.points(
            [
              [9, 19],
              [9, 20],
              [10, 21],
              [14, 19],
              [14, 20],
              [13, 21],
            ],
            top.light,
          );
          art.set(13, 26, top.light);
        },
      };
    case "tracksuit":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        cuff: accent.base,
        detail: () => {
          art.rect(8, 23, 8, 1, accent.base);
          art.rect(9, 19, 6, 1, accent.base);
          if (front) for (let row = 20; row <= 27; row++) art.set(12, row, top.dark);
          for (const arm of b.arms)
            if (!(b.raising && arm.side))
              art.rect(
                arm.x + (arm.side ? 1 : 0),
                arm.from + 1,
                1,
                Math.max(1, arm.to - arm.from - 1),
                accent.base,
              );
        },
      };
    case "dress":
      return {
        cloth: top,
        sleeve: top,
        length: SHORT,
        detail: () => {
          if (front) {
            art.rect(10, 19, 4, 1, skin.base);
            art.rect(11, 20, 2, 1, skin.shade);
          }
          dressSkirt(b, top);
        },
      };
    case "blanket":
      return { cloth: top, sleeve: null, length: NONE };
    case "none":
      return {
        cloth: null,
        sleeve: null,
        length: NONE,
        detail: () => {
          if (front) {
            art.rect(9, 22, 2, 1, skin.shade);
            art.rect(13, 22, 2, 1, skin.shade);
            art.set(12, 26, skin.shade);
          } else for (let row = 20; row <= 26; row++) art.set(12, row, skin.shade);
        },
      };
    case "narutoJacket": {
      const orange = hdTones(C.orange),
        black = hdTones(C.black);
      return {
        cloth: orange,
        sleeve: orange,
        length: LONG,
        cuff: C.black,
        shoulders: black,
        detail: () => {
          art.rect(8, 19, 8, 3, black.base);
          art.rect(14, 19, 2, 3, black.shade);
          art.rect(9, 19, 6, 1, C.zipper);
          for (const arm of b.arms)
            if (!(b.raising && arm.side))
              art.rect(arm.x, arm.from, 2, 2, arm.side ? black.shade : black.base);
          if (front) {
            for (let row = 20; row <= 27; row++) art.set(12, row, C.zipper);
            art.rect(11, 19, 2, 1, skin.shade);
          } else {
            art.rect(11, 23, 3, 1, C.swirl);
            art.points(
              [
                [11, 24],
                [13, 24],
              ],
              C.swirl,
            );
            art.rect(11, 25, 3, 1, C.swirl);
          }
        },
      };
    }
    case "zoroShirt": {
      const tee = hdTones(C.tee),
        green = hdTones(C.haramaki);
      return {
        cloth: tee,
        sleeve: tee,
        length: SHORT,
        detail: () => {
          art.rect(8, 24, 8, 4, green.base);
          art.set(8, 24, green.light);
          art.rect(14, 24, 2, 4, green.shade);
          art.rect(8, 25, 8, 1, green.dark);
          if (front) art.rect(10, 19, 4, 1, tee.shade);
        },
      };
    }
    case "luffyVest": {
      const red = hdTones(C.vest);
      return {
        cloth: front ? null : red,
        sleeve: null,
        length: NONE,
        shoulders: red,
        detail: () => {
          if (!front) return;
          art.rect(8, 19, 2, 9, red.light);
          art.rect(10, 20, 1, 8, red.base);
          art.rect(14, 19, 2, 9, red.shade);
          art.set(13, 20, red.base);
          art.points(
            [
              [10, 23],
              [10, 25],
            ],
            C.button,
          );
          art.set(12, 24, skin.shade);
        },
      };
    }
    case "sanjiSuit": {
      const suit = hdTones(C.suit),
        shirt = hdTones(C.shirt);
      return {
        cloth: suit,
        sleeve: suit,
        length: LONG,
        cuff: C.shirt,
        detail: () => {
          if (!front) {
            art.rect(11, 20, 1, 8, suit.shade);
            return;
          }
          art.rect(10, 19, 4, 5, shirt.base);
          art.rect(13, 19, 1, 5, shirt.shade);
          art.rect(11, 19, 2, 5, C.tie);
          art.set(11, 24, C.tie);
          art.points(
            [
              [9, 19],
              [9, 20],
              [10, 21],
              [14, 19],
              [14, 20],
              [13, 21],
            ],
            suit.light,
          );
          art.set(13, 26, C.shine);
        },
      };
    }
    case "kakashiVest": {
      const flak = hdTones(C.flak),
        navy = hdTones(C.navy);
      return {
        cloth: flak,
        sleeve: navy,
        length: LONG,
        cuff: C.glove,
        detail: () => {
          for (const arm of b.arms)
            if (!(b.raising && arm.side))
              art.set(arm.x + (arm.side ? 1 : 0), arm.from + 1, C.swirl);
          if (front) {
            for (let row = 20; row <= 27; row++) art.set(12, row, flak.dark);
            art.rect(9, 23, 2, 2, flak.light);
            art.rect(13, 23, 2, 2, flak.light);
            art.points(
              [
                [9, 23],
                [13, 23],
              ],
              flak.dark,
            );
            art.rect(9, 19, 6, 1, flak.shade);
          } else {
            art.rect(9, 19, 6, 1, flak.shade);
            art.rect(11, 23, 3, 1, C.swirl);
            art.points(
              [
                [11, 24],
                [13, 24],
              ],
              C.swirl,
            );
            art.rect(11, 25, 3, 1, C.swirl);
          }
        },
      };
    }
    case "bomber":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        cuff: W.neonCyan,
        detail: () => {
          art.rect(9, 19, 6, 1, W.neonCyan);
          art.rect(8, 27, 8, 1, W.neonCyan);
          if (front) {
            for (let row = 20; row <= 26; row++) art.set(12, row, top.dark);
            art.set(9, 23, W.neonPink);
            art.set(10, 23, W.neonPink);
          } else art.rect(8, 23, 8, 1, top.shade);
          for (const arm of b.arms)
            if (!(b.raising && arm.side) && !arm.side) art.set(arm.x, arm.from + 1, W.neonPink);
        },
      };
    case "kimono":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        detail: () => {
          for (const arm of b.arms)
            if (!(b.raising && arm.side) && !b.sit)
              art.rect(
                arm.side ? arm.x + 2 : arm.x - 1,
                arm.from + 2,
                1,
                3,
                arm.side ? top.shade : top.light,
              );
          art.rect(8, 25, 8, 2, accent.base);
          art.rect(8, 26, 8, 1, accent.shade);
          art.set(8, 25, accent.light);
          if (front) {
            for (let i = 0; i < 6; i++) {
              art.set(10 + i, 19 + i, top.dark);
              art.set(9 + i, 19 + i, top.light);
            }
            art.rect(11, 19, 3, 1, skin.base);
            art.rect(12, 20, 2, 1, skin.base);
            art.set(13, 21, skin.shade);
          } else {
            art.rect(10, 24, 4, 3, accent.light);
            art.rect(11, 25, 2, 1, accent.dark);
          }
        },
      };
    case "spacesuit":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        cuff: W.steel,
        detail: () => {
          art.rect(8, 19, 8, 1, W.steel);
          art.rect(8, 19, 2, 1, W.steelLight);
          art.rect(8, 27, 8, 1, W.steelDark);
          if (front) {
            art.rect(9, 23, 5, 3, W.steelDark);
            art.rect(10, 23, 3, 1, W.steel);
            art.set(10, 24, W.led);
            art.set(11, 24, W.neonLime);
            art.set(12, 24, W.neonCyan);
          } else {
            art.rect(9, 22, 6, 4, W.steel);
            art.rect(9, 22, 6, 1, W.steelLight);
          }
        },
      };
    case "armor": {
      const steel = hdTones(W.steel);
      return {
        cloth: steel,
        sleeve: steel,
        length: LONG,
        cuff: W.steelDark,
        detail: () => {
          art.rect(9, 19, 6, 1, W.steelLight);
          art.rect(10, 21, 4, 7, top.base);
          art.rect(10, 21, 1, 7, top.light);
          art.rect(13, 21, 1, 7, top.shade);
          art.rect(11, 23, 2, 1, W.gold);
          art.rect(8, 26, 8, 1, W.leather);
          for (const arm of b.arms)
            if (!(b.raising && arm.side)) {
              const x = arm.side ? arm.x - 1 : arm.x - 1;
              art.rect(x, arm.from - 1, 4, 2, arm.side ? steel.shade : steel.light);
              art.set(x + 1, arm.from - 1, W.steelLight);
            }
        },
      };
    }
    case "wizardCape":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        cuff: top.dark,
        detail: () => {
          if (front) {
            art.set(9, 23, W.star);
            art.set(13, 25, W.star);
            art.set(10, 26, W.star);
            art.rect(8, 19, 2, 2, top.dark);
            art.rect(14, 19, 2, 2, top.dark);
            art.rect(10, 19, 4, 1, top.dark);
            art.rect(11, 20, 2, 1, W.gold);
          } else cape(b, top, true);
        },
      };
    case "pirateShirt":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        cuff: top.light,
        detail: () => {
          for (const arm of b.arms)
            if (!(b.raising && arm.side) && !b.sit)
              art.rect(
                arm.side ? arm.x + 2 : arm.x - 1,
                arm.from + 2,
                1,
                2,
                arm.side ? top.shade : top.light,
              );
          if (front) {
            art.rect(10, 19, 4, 4, skin.base);
            art.rect(11, 23, 2, 1, skin.shade);
            art.points(
              [
                [9, 19],
                [14, 19],
              ],
              top.light,
            );
            art.points(
              [
                [11, 20],
                [12, 21],
                [11, 22],
              ],
              W.strap,
            );
          }
          art.rect(8, 26, 8, 2, accent.base);
          art.rect(8, 27, 8, 1, accent.shade);
          if (front && !b.sit) {
            art.set(9, 28, accent.base);
            art.set(9, 29, accent.shade);
          }
        },
      };
    case "hawaiian":
      return {
        cloth: top,
        sleeve: top,
        length: SHORT,
        detail: () => {
          for (const [x, y] of front
            ? ([
                [9, 22],
                [13, 23],
                [10, 26],
                [14, 26],
              ] as const)
            : ([
                [9, 23],
                [12, 22],
                [14, 26],
                [10, 26],
              ] as const)) {
            art.set(x, y, accent.base);
            art.set(x + 1, y, accent.light);
            art.set(x, y + 1, accent.shade);
            art.set(x + 1, y + 1, W.petalYellow);
          }
          for (const arm of b.arms)
            if (!(b.raising && arm.side)) art.set(arm.x + 1, arm.from, accent.base);
          if (front) {
            art.rect(11, 19, 2, 2, skin.base);
            art.set(12, 21, skin.shade);
            art.points(
              [
                [9, 19],
                [10, 19],
                [10, 20],
                [13, 19],
                [14, 19],
                [13, 20],
              ],
              top.light,
            );
          } else art.rect(9, 19, 6, 1, top.light);
        },
      };
    case "sailor":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        cuff: accent.base,
        detail: () => {
          if (front) {
            for (let i = 0; i < 4; i++) {
              art.rect(8 + i, 19 + i, 2, 1, accent.base);
              art.rect(14 - i, 19 + i, 2, 1, accent.base);
            }
            art.rect(10, 19, 4, 1, skin.base);
            art.rect(11, 20, 2, 1, skin.base);
            art.set(12, 21, skin.shade);
            art.rect(10, 23, 4, 1, W.red);
            art.rect(11, 24, 2, 2, W.red);
            art.set(11, 23, hdTones(W.red).light);
          } else {
            art.rect(8, 19, 8, 4, accent.base);
            art.rect(8, 22, 8, 1, W.white);
          }
        },
      };
    case "labCoat": {
      const coat = hdTones(W.white);
      return {
        cloth: coat,
        sleeve: coat,
        length: LONG,
        cuff: W.whiteShade,
        detail: () => {
          if (front) {
            art.rect(10, 19, 4, 9, accent.base);
            art.rect(11, 19, 2, 1, accent.light);
            art.rect(9, 19, 1, 9, W.whiteShade);
            art.rect(14, 19, 1, 9, W.whiteShade);
            art.points(
              [
                [9, 19],
                [9, 20],
                [14, 19],
                [14, 20],
              ],
              W.white,
            );
            art.set(9, 22, W.blue);
            art.set(9, 23, W.blue);
          } else {
            art.rect(9, 19, 6, 1, W.whiteShade);
            for (let row = 22; row <= 27; row++) art.set(12, row, W.whiteShade);
          }
          if (!b.sit) {
            art.rect(7, 28, 3, 3, coat.light);
            art.rect(14, 28, 3, 3, coat.shade);
            if (!front) art.rect(10, 28, 4, 3, coat.base);
          }
        },
      };
    }
    case "chainmail": {
      const steel = hdTones(W.steel);
      return {
        cloth: steel,
        sleeve: steel,
        length: LONG,
        detail: () => {
          for (let row = 19; row <= 27; row++)
            for (let x = 7; x <= 16; x++)
              if ((x + row) % 2 && art.get(x, row) && art.get(x, row) !== b.skin.base)
                art.set(x, row, x > 14 ? W.steelDark : steel.shade);
          for (const arm of b.arms)
            if (!(b.raising && arm.side))
              for (let row = arm.from; row <= arm.to; row++)
                if ((arm.x + row) % 2) art.set(arm.x, row, steel.shade);
          art.rect(8, 26, 8, 1, W.leather);
          art.set(11, 26, W.gold);
          if (!b.sit) for (let x = 8; x <= 15; x += 2) art.set(x, 28, steel.base);
        },
      };
    }
    case "captainVest":
      return {
        cloth: top,
        sleeve: accent,
        length: LONG,
        cuff: accent.shade,
        detail: () => {
          if (front) {
            art.rect(10, 19, 4, 3, accent.base);
            art.rect(11, 19, 2, 1, accent.light);
            art.points(
              [
                [9, 19],
                [14, 19],
              ],
              W.gold,
            );
            for (const row of [23, 25])
              art.points(
                [
                  [10, row],
                  [13, row],
                ],
                W.gold,
              );
            for (let row = 22; row <= 27; row++) art.set(12, row, top.dark);
          } else {
            art.rect(9, 19, 6, 1, W.gold);
            art.rect(8, 26, 8, 1, top.dark);
          }
          for (const arm of b.arms)
            if (!(b.raising && arm.side)) {
              art.rect(arm.x, arm.from, 2, 1, W.gold);
              art.set(arm.x + (arm.side ? 1 : 0), arm.from + 1, W.goldDark);
            }
        },
      };
    case "cardigan":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        cuff: top.shade,
        detail: () => {
          art.rect(8, 27, 8, 1, top.shade);
          if (front) {
            for (let i = 0; i < 4; i++)
              art.rect(10 + Math.floor(i / 2), 19 + i, 4 - i, 1, accent.base);
            art.rect(11, 19, 2, 1, skin.shade);
            for (let row = 19; row <= 27; row++)
              art.set(row < 23 ? 9 + Math.floor((row - 19) / 2) : 11, row, top.dark);
            art.points(
              [
                [12, 23],
                [12, 25],
              ],
              top.light,
            );
            art.rect(14, 25, 1, 1, top.shade);
          }
        },
      };
    case "apron":
      return {
        cloth: accent,
        sleeve: accent,
        length: LONG,
        detail: () => {
          if (front) {
            art.rect(9, 23, 6, 5, top.base);
            art.rect(9, 23, 1, 5, top.light);
            art.rect(14, 23, 1, 5, top.shade);
            art.rect(11, 25, 2, 1, top.shade);
            art.rect(9, 19, 1, 4, top.base);
            art.rect(14, 19, 1, 4, top.shade);
            art.rect(8, 24, 1, 1, top.shade);
            art.rect(15, 24, 1, 1, top.shade);
            if (!b.sit) {
              art.rect(9, 28, 6, 3, top.base);
              art.rect(14, 28, 1, 3, top.shade);
              art.rect(9, 30, 6, 1, top.shade);
            }
          } else {
            for (let i = 0; i < 6; i++) {
              art.set(9 + Math.floor(i / 2), 19 + i, top.base);
              art.set(14 - Math.floor(i / 2), 19 + i, top.base);
            }
            art.rect(10, 25, 4, 1, top.base);
            art.points(
              [
                [11, 26],
                [12, 26],
              ],
              top.shade,
            );
          }
        },
      };
    case "overalls":
      return {
        cloth: accent,
        sleeve: accent,
        length: SHORT,
        detail: () => {
          if (front) {
            art.rect(9, 23, 6, 5, top.base);
            art.rect(14, 23, 1, 5, top.shade);
            art.rect(9, 19, 1, 4, top.base);
            art.rect(14, 19, 1, 4, top.shade);
            art.rect(10, 19, 4, 1, accent.shade);
            art.points(
              [
                [9, 23],
                [14, 23],
              ],
              W.gold,
            );
            art.rect(11, 24, 2, 2, top.shade);
          } else {
            for (let i = 0; i < 6; i++) {
              art.set(9 + Math.floor(i / 2), 19 + i, top.base);
              art.set(14 - Math.floor(i / 2), 19 + i, top.base);
            }
            art.rect(8, 25, 8, 3, top.base);
          }
        },
      };
    case "jersey":
      return {
        cloth: top,
        sleeve: top,
        length: SHORT,
        cuff: accent.base,
        detail: () => {
          if (front) {
            for (const x of [9, 12, 15]) art.rect(x, 20, 1, 8, accent.base);
            art.rect(10, 19, 4, 1, accent.base);
            art.rect(11, 20, 2, 1, accent.base);
            art.set(14, 22, W.gold);
          } else {
            art.rect(9, 19, 6, 1, accent.base);
            art.pattern(9, 22, [".x.xxx", "xx.x.x", ".x.x.x", ".x.x.x", ".x.xxx"], {
              x: accent.base,
            });
          }
        },
      };
    case "bikerJacket":
      return {
        cloth: top,
        sleeve: top,
        length: LONG,
        cuff: W.steelDark,
        detail: () => {
          art.rect(8, 27, 8, 1, top.dark);
          art.set(13, 27, W.steel);
          if (front) {
            for (let i = 0; i < 9; i++) art.set(14 - Math.floor(i / 2), 19 + i, W.steel);
            art.rect(9, 19, 3, 1, top.light);
            art.rect(9, 20, 2, 1, top.light);
            art.set(9, 21, top.light);
            art.rect(12, 19, 2, 1, skin.shade);
            art.points(
              [
                [9, 19],
                [15, 19],
                [9, 25],
              ],
              W.steelLight,
            );
          } else {
            art.rect(9, 19, 6, 1, top.dark);
            art.rect(9, 21, 6, 1, top.shade);
          }
        },
      };
  }
}

/** The skirt of a dress, flaring from the waist: over the hips, the lap when seated. */
function dressSkirt(b: Body, cloth: Tones) {
  const { art } = b;
  art.rect(8, 25, 8, 1, cloth.shade);
  if (b.sit) {
    const width = b.front ? 11 : 9;
    art.rect(7, 27, width, 3, cloth.base);
    art.rect(7, 30, width, 1, cloth.shade);
    art.points(
      [
        [7, 27],
        [7, 28],
      ],
      cloth.light,
    );
    if (b.front)
      art.points(
        [
          [11, 29],
          [14, 29],
        ],
        cloth.shade,
      );
    return;
  }
  band(
    art,
    26,
    30,
    (row) => {
      const flare = (row - 26) / 4;
      return [8 - flare * 2.4, 16 + flare * 2.4];
    },
    (x, row) =>
      row === 30
        ? cloth.shade
        : x < 9
          ? cloth.light
          : x > 14
            ? cloth.shade
            : x === 11 && row > 28
              ? cloth.shade
              : cloth.base,
  );
}

/** A cape from the shoulders to the calves, flaring out: behind the body from the front (painted first), over the back. */
export function cape(b: Body, cloth: Tones, over: boolean) {
  const from = 20,
    to = b.sit ? 30 : 33;
  band(
    b.art,
    from,
    to,
    (row) => {
      const flare = (row - from) / (to - from);
      return [6.5 - flare * 4, 17.5 + flare * 4];
    },
    (x, row) => {
      if (!over) return x < 12 ? cloth.shade : cloth.dark;
      const fold = (x === 9 || x === 15) && row > from + 4;
      return fold ? cloth.shade : x < 8 ? cloth.light : x > 16 ? cloth.shade : cloth.base;
    },
  );
}

/** The torso, the shoulders and the arms in the top's cloth (or bare), the hands; then what the top adds. */
export function paintTop(b: Body) {
  const { art, skin } = b;
  if (b.look.top === "blanket") {
    paintBlanket(b);
    return;
  }
  const spec = topOf(b.look, b);
  const cloth = spec.cloth ?? skin;
  // the torso, lit from the left, its shoulders
  art.rect(8, 19, 8, 9, cloth.base);
  for (let row = 20; row <= 27; row++) {
    art.set(8, row, cloth.light);
    art.set(14, row, cloth.shade);
    art.set(15, row, cloth.shade);
  }
  art.rect(8, 27, 8, 1, cloth.shade);
  const shoulders = spec.shoulders ?? (spec.length === "none" ? skin : (spec.sleeve ?? cloth));
  art.rect(7, 20, 1, 3, shoulders.base);
  art.rect(16, 20, 1, 3, shoulders.shade);
  art.set(8, 19, cloth.light);
  // a round neckline under the chin
  if (b.front) art.rect(10, 19, 4, 1, spec.cloth ? cloth.shade : cloth.base);
  for (const arm of b.arms) paintArm(b, arm, spec);
  spec.detail?.(b);
  if (b.look.watch && b.front && !b.typing) {
    const near = b.arms.find((arm) => arm.side === 0);
    if (near) {
      art.rect(near.x, near.to, 2, 1, HD_INK.watch);
      art.set(near.x + 1, near.to, HD_INK.watchFace);
    }
  }
}

/** An arm: the sleeve as far as it goes, then skin; seated from the front, the forearm forward; the hand. */
function paintArm(b: Body, arm: Arm, spec: Top) {
  const { art, skin } = b;
  if (b.raising && arm.side === 1) return;
  const sleeve = spec.sleeve ?? skin;
  const covered = (row: number) =>
    spec.length === "long" || (spec.length === "short" && row <= arm.from + 2);
  for (let row = arm.from; row <= arm.to; row++) {
    const tones = covered(row) ? sleeve : skin;
    art.set(arm.x, row, arm.side ? tones.base : tones.light);
    art.set(arm.x + 1, row, arm.side ? tones.shade : tones.base);
  }
  if (spec.length === "long" && spec.cuff && !arm.forearm) art.rect(arm.x, arm.to, 2, 1, spec.cuff);
  if (arm.forearm) {
    const { x, y, width } = arm.forearm;
    const tones = spec.length === "long" ? sleeve : skin;
    art.rect(x, y, width, 2, tones.base);
    art.rect(x, y + 1, width, 1, tones.shade);
    art.rect(x + 1, y, Math.max(1, width - 2), 1, tones.light);
    if (spec.length === "long" && spec.cuff) art.rect(x + width - 1, y, 1, 2, spec.cuff);
  }
  const hand = b.look.top === "kakashiVest" ? hdTones(C.glove) : skin;
  art.rect(arm.hand.x, arm.hand.y, 2, 2, hand.base);
  art.set(arm.hand.x + 1, arm.hand.y + 1, hand.shade);
  art.set(arm.hand.x, arm.hand.y, hand.light);
}

/** The far arm raised beside the head, the hand waving (drawn after the head, on its own layer, so it reads over it). */
export function paintRaisedArm(art: Art, b: Body) {
  const spec = topOf(b.look, b);
  const skin = b.skin;
  const sleeve = b.look.top === "blanket" ? hdTones(b.look.topColor) : (spec.sleeve ?? skin);
  const long = b.look.top === "blanket" || spec.length === "long";
  for (let row = 14; row <= 21; row++) {
    const x = Math.round(17.4 + (21 - row) * 0.9);
    const tones =
      long || row >= 19
        ? spec.length === "none" && b.look.top !== "blanket"
          ? skin
          : sleeve
        : skin;
    art.set(x, row, tones.light);
    art.set(x + 1, row, tones.base);
    art.set(x + 2, row, row > 18 ? tones.shade : tones.base);
  }
  const hand = b.look.top === "kakashiVest" ? hdTones(C.glove) : skin;
  ball(art, 25.6 + b.step, 11.6 - b.step * 0.5, 1.9, 2, hand);
  // the thumb
  art.set(23 + b.step, 12, hand.base);
}

/** The far arm bent up, a mug at the lips (drawn after the head, on its own layer, so it reads over it). */
export function paintSippingArm(art: Art, b: Body) {
  const spec = topOf(b.look, b);
  const skin = b.skin;
  const blanket = b.look.top === "blanket";
  const sleeve = blanket ? hdTones(b.look.topColor) : (spec.sleeve ?? skin);
  const upper = spec.length === "none" && !blanket ? skin : sleeve;
  const lower = blanket || spec.length === "long" ? sleeve : skin;
  for (let row = 21; row <= 24; row++) {
    art.set(17, row, upper.base);
    art.set(18, row, upper.shade);
  }
  const lips = 15 - HEAD_LIFT;
  for (let row = lips + 4; row <= 23; row++) {
    art.set(16, row, lower.light);
    art.set(17, row, lower.base);
  }
  if (b.front) {
    art.rect(13, lips, 3, 3, HD_INK.mug);
    art.rect(15, lips, 1, 3, HD_INK.mugShade);
    art.rect(13, lips, 3, 1, HD_INK.mugRim);
  }
  const hand = b.look.top === "kakashiVest" ? hdTones(C.glove) : skin;
  ball(art, 16.4, lips + 2.4, 1.5, 1.5, hand);
}

/** A blanket wrapped all round, the head poking out of it: a soft lump with a few folds. */
function paintBlanket(b: Body) {
  const { art } = b;
  const cloth = hdTones(b.look.topColor);
  const sway = b.walk ? (b.step ? 1 : -1) : 0;
  const bottom = b.sit ? 31 : 35;
  band(
    art,
    17,
    bottom,
    (row) => {
      const t = (row - 17) / (bottom - 17);
      const half = 6 + Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.6) * 4.5;
      return [12 - half + sway * t, 12 + half + sway * t];
    },
    (x, row) =>
      row >= bottom - 1 ? cloth.shade : x < 6 ? cloth.light : x > 17 ? cloth.shade : cloth.base,
  );
  for (let row = 21; row < bottom - 1; row++)
    art.set(Math.round(14 + (row - 21) * 0.25 + sway * 0.5), row, cloth.shade);
  for (let row = 23; row < bottom - 2; row++)
    art.set(Math.round(8 - (row - 23) * 0.2), row, cloth.light);
  art.rect(9, 18, 6, 2, cloth.light);
  // the feet peeking out under it, when standing
  if (!b.sit)
    for (const leg of b.legs) {
      art.rect(leg.shoeX + 1, 34, 2, 2, b.skin.base);
      art.set(leg.shoeX + 1, 35, b.skin.shade);
    }
}
