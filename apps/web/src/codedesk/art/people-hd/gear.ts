// Ported from OpenSpace src/room/hd/gear.ts (MIT, see ../../NOTICE): what is worn round the neck,
// on a shoulder, on the back, at the waist and in the hand. What hangs behind the body (a cape,
// wings, a shell's rim) is painted before it, the rest after.
import { cape } from "./body.ts";
import { ball, flipRows, hdTones, type Art, type Body } from "./kit.ts";
import { COSTUME_COLORS as C, PEOPLE_INK as INK, WARDROBE_COLORS as W } from "./palette.ts";

/** Feathered wings, the left one from this grid, the right one mirrored; their inner columns join the back. */
const WING = [
  "ll..........",
  "lhl.........",
  "lhbl........",
  "lhbbll......",
  ".lhbbbbll...",
  ".lhbbbbbbbl.",
  ".lbbbbbbbbbs",
  "..sbbsbbbbs.",
  "..sbsbbbbs..",
  "...sbsbbs...",
  "...s.sbs....",
  "......s.....",
];

function wings(art: Art, colour: string, y: number) {
  const feathers = hdTones(colour),
    shine = hdTones(feathers.light).light;
  art.pattern(-6, y, WING, { h: shine, l: feathers.light, b: feathers.base, s: feathers.shade });
  art.pattern(18, y, flipRows(WING), {
    h: feathers.light,
    l: feathers.base,
    b: feathers.shade,
    s: feathers.dark,
  });
}

/** A round shield: painted quarters, a wooden rim, an iron boss; `behind`: its bare boards, seen past the body. */
function shield(art: Art, colour: string, behind: boolean) {
  const paint = hdTones(colour);
  for (let y = 15; y <= 33; y++)
    for (let x = 3; x <= 21; x++) {
      const d = Math.hypot(x + 0.5 - 12, y + 0.5 - 24);
      if (d > 8.6) continue;
      const quarter = x < 12 === y < 24;
      art.set(
        x,
        y,
        d > 7.4
          ? (x + y) % 3
            ? W.wood
            : W.woodDark
          : behind
            ? W.woodDark
            : d < 1.6
              ? x < 12 && y < 24
                ? W.steelLight
                : W.steelDark
              : d < 2.5
                ? W.steel
                : quarter
                  ? x < 12
                    ? paint.light
                    : paint.base
                  : x < 12
                    ? W.white
                    : W.whiteShade,
      );
    }
}

/** A turtle's shell: a dome of plates lit from the top left, a notched rim; `behind`: its shaded edge, seen past the body. */
function shell(art: Art, colour: string, behind: boolean) {
  const plates = hdTones(colour);
  const inside = (x: number, y: number) =>
    ((x + 0.5 - 12) / 10.6) ** 2 + ((y + 0.5 - 24) / 7.6) ** 2 <= 1;
  for (let y = 16; y <= 32; y++)
    for (let x = 1; x <= 23; x++) {
      if (!inside(x, y)) continue;
      const edge =
        !inside(x - 1, y) ||
        !inside(x + 1, y) ||
        !inside(x, y - 1) ||
        !inside(x, y + 1) ||
        !inside(x - 1, y - 1) ||
        !inside(x + 1, y + 1);
      const middle = x > 8 && x < 15;
      const seam = !behind && (x === 8 || x === 15 || (middle ? y === 21 || y === 27 : y === 24));
      art.set(
        x,
        y,
        edge
          ? (x + y) % 2
            ? W.shellRim
            : W.shellRimDark
          : behind
            ? x < 12
              ? plates.base
              : plates.shade
            : seam
              ? plates.dark
              : y < 20 || x < 7
                ? plates.light
                : x > 16 || y > 28
                  ? plates.shade
                  : plates.base,
      );
    }
}

/** A space helmet's glass, behind the head it is round. */
export const paintHelmetGlass = (art: Art) => art.ellipse(12, 9.5, 13.6, 13.3, W.glass);

/** What hangs behind the body, painted before it: a cape, the back gear's edges. */
export function paintGearBehind(art: Art, b: Body) {
  const look = b.worn;
  if (b.front && look.top === "wizardCape") cape(b, hdTones(look.topColor), false);
  if (look.top === "blanket") return;
  switch (look.backGear) {
    case "jetpack":
      if (b.front)
        for (const [x, tone, lit] of [
          [3, W.steel, W.steelLight],
          [19, W.steelDark, W.steel],
        ] as const) {
          art.rect(x, 17, 3, 10, tone);
          art.rect(x, 17, 1, 10, lit);
          art.rect(x, 17, 3, 2, W.red);
          art.set(x + 1, 16, W.red);
          art.set(x + 1, 27, W.rubber);
        }
      break;
    case "backpack":
      if (b.front) {
        const bag = hdTones(W.bag);
        art.rect(4, 18, 16, 2, bag.base);
        art.rect(5, 17, 14, 1, bag.light);
        art.rect(3, 20, 2, 8, bag.base);
        art.rect(19, 20, 2, 8, bag.shade);
        art.rect(3, 25, 2, 1, W.strap);
        art.rect(19, 25, 2, 1, W.strap);
      }
      break;
    case "backSword":
      if (!b.front) break;
      for (const [x, y] of [
        [19, 19],
        [20, 18],
        [21, 17],
        [22, 16],
      ] as const) {
        art.set(x, y, (x + y) % 2 ? W.leather : W.leatherDark);
        art.set(x + 1, y, W.leatherDark);
      }
      art.points(
        [
          [23, 15],
          [24, 14],
        ],
        W.gold,
      );
      art.points(
        [
          [17, 19],
          [18, 20],
          [19, 21],
        ],
        W.gold,
      );
      art.points(
        [
          [4, 29],
          [3, 30],
          [2, 31],
        ],
        W.steel,
      );
      art.points(
        [
          [4, 30],
          [3, 31],
        ],
        W.steelDark,
      );
      break;
    case "guitar":
      if (b.front) {
        art.rect(19, 13, 2, 7, W.fret);
        art.rect(19, 10, 3, 3, W.guitarDark);
        art.points(
          [
            [19, 11],
            [21, 11],
          ],
          W.steelLight,
        );
      }
      break;
    case "shell":
      if (b.front) shell(art, look.backColor, true);
      break;
    case "wings":
      if (b.front) wings(art, look.backColor, 14);
      break;
    case "quiver":
      if (b.front) {
        art.pattern(
          0,
          11,
          [
            ".r....",
            "rwr...",
            ".rf.r.",
            "..frwr",
            "..f.rf",
            "..gggg",
            "..llld",
            "...lld",
            "...lld",
            "...lld",
          ],
          { r: W.red, w: W.white, f: W.fret, g: W.gold, l: W.leather, d: W.leatherDark },
        );
      }
      break;
    case "shield":
      if (b.front) shield(art, look.backColor, true);
      break;
  }
}

/** The gear worn over the body, after the top: round the neck, on the shoulders, on the back, at the waist, in hand. */
export function paintGear(art: Art, b: Body) {
  const look = b.worn,
    front = b.front;
  const covered = look.top === "blanket";
  // a knitted scarf in the accent colour, striped, one end hanging down
  if (look.neckGear === "scarf") {
    const wool = hdTones(look.accentColor);
    art.rect(6, 18, 12, 3, wool.base);
    art.rect(6, 20, 12, 1, wool.shade);
    art.set(6, 18, wool.light);
    for (let x = 7; x < 18; x += 3) art.set(x, 19, wool.light);
    const end = front ? 13 : 9;
    for (let row = 21; row <= 26; row++) art.rect(end, row, 3, 1, row % 2 ? wool.base : W.white);
    art.rect(end, 27, 3, 1, wool.shade);
    art.set(end + 2, 21, wool.shade);
  }
  if (look.neckGear === "lei") {
    const petals = [W.petalPink, W.petalYellow, W.petalWhite, W.petalRed, W.petalPurple];
    const spots = front
      ? ([
          [6, 19],
          [8, 21],
          [10, 22],
          [13, 22],
          [15, 21],
          [17, 19],
        ] as const)
      : ([
          [6, 19],
          [9, 19],
          [12, 19],
          [15, 19],
          [17, 19],
        ] as const);
    spots.forEach(([x, y], index) => {
      art.rect(x, y, 2, 2, petals[index % petals.length] ?? W.petalPink);
      art.set(x + (index % 2), y, W.petalYellow);
      art.set(x + 1 - (index % 2), y + 1, petals[(index + 2) % petals.length] ?? W.petalPink);
    });
  }
  if (!covered)
    switch (look.backGear) {
      case "jetpack":
        if (front) {
          art.rect(9, 21, 1, 7, W.strap);
          art.rect(14, 21, 1, 7, W.strap);
          art.rect(9, 24, 6, 1, W.strap);
          break;
        }
        for (const x of [6, 14]) {
          art.rect(x, 19, 4, 10, W.steel);
          art.rect(x, 19, 1, 10, W.steelLight);
          art.rect(x + 3, 19, 1, 10, W.steelDark);
          art.rect(x, 19, 4, 2, W.red);
          art.rect(x + 1, 18, 2, 1, W.red);
          art.rect(x, 25, 4, 1, W.steelDark);
          art.rect(x + 1, 29, 2, 1, W.rubber);
        }
        art.rect(10, 21, 4, 5, W.steelDark);
        art.rect(10, 21, 4, 1, W.steel);
        art.set(11, 23, W.neonLime);
        art.set(12, 23, W.red);
        break;
      case "backpack": {
        const bag = hdTones(W.bag);
        if (front) {
          art.rect(9, 21, 1, 6, W.strap);
          art.rect(14, 21, 1, 6, W.strap);
          break;
        }
        art.rect(6, 19, 12, 10, bag.base);
        art.rect(7, 18, 10, 1, bag.light);
        art.rect(6, 19, 2, 10, bag.light);
        art.rect(16, 19, 2, 10, bag.shade);
        art.rect(6, 19, 12, 1, bag.light);
        art.rect(6, 22, 12, 1, bag.dark);
        art.rect(11, 22, 2, 2, W.steelLight);
        art.rect(8, 25, 8, 3, bag.shade);
        art.rect(8, 25, 8, 1, bag.dark);
        art.rect(6, 28, 12, 1, bag.dark);
        break;
      }
      case "backSword":
        if (front) {
          for (let i = 0; i < 8; i++) art.set(8 + i, 20 + i, W.leather);
          break;
        }
        for (let i = 0; i < 16; i++) {
          const x = 1 + i,
            y = 15 + i;
          art.set(
            x,
            y,
            i < 4 ? (i % 2 ? W.leather : W.leatherDark) : i % 2 ? W.steel : W.steelLight,
          );
          if (i >= 5) art.set(x - 1, y, W.steelDark);
        }
        art.points(
          [
            [3, 21],
            [4, 20],
            [5, 19],
            [6, 18],
            [0, 14],
          ],
          W.gold,
        );
        break;
      case "guitar": {
        const wood = hdTones(W.guitar);
        if (front) {
          for (let i = 0; i < 9; i++) art.set(8 + Math.floor(i * 0.9), 20 + i, W.strap);
          for (let i = 0; i < 8; i++) art.set(13 + i, 25 - i, W.fret);
          ball(art, 10, 27, 4.4, 3.4, wood);
          art.rect(9, 27, 2, 1, W.guitarDark);
          art.set(8, 28, W.fret);
        } else {
          for (let i = 0; i < 10; i++) art.set(16 - i, 24 - i, W.fret);
          ball(art, 14, 26.5, 4.6, 3.6, {
            light: wood.shade,
            base: wood.shade,
            shade: wood.dark,
            dark: wood.dark,
          });
          art.rect(4, 12, 3, 3, W.guitarDark);
          for (let i = 0; i < 9; i++) art.set(8 + Math.floor(i * 0.9), 20 + i, W.strap);
        }
        break;
      }
      case "shell":
        if (!front) shell(art, look.backColor, false);
        break;
      case "wings":
        if (!front) wings(art, look.backColor, 14);
        break;
      case "quiver":
        if (front) {
          for (let i = 0; i < 8; i++) art.set(8 + i, 20 + i, W.leather);
          break;
        }
        for (let t = 0; t < 13; t++) {
          const x = 17 - Math.floor(t * 0.8);
          art.rect(x - 1, 17 + t, 3, 1, t === 0 ? W.gold : t % 3 ? W.leather : W.leatherDark);
        }
        art.pattern(20, 11, ["...r.", "..rwr", ".r.fr", "rwrf.", ".rff.", ".ff..", "ff..."], {
          r: W.red,
          w: W.white,
          f: W.fret,
        });
        break;
      case "shield":
        if (front) {
          for (let i = 0; i < 8; i++) art.set(15 - i, 20 + i, W.leather);
          break;
        }
        shield(art, look.backColor, false);
        break;
    }
  // swords at the hip: the far side from the front, the near one from behind; an earring each for their swordsman
  if (!covered && (look.waistGear === "swords" || look.waistGear === "katana")) {
    const blades =
      look.waistGear === "swords"
        ? ([
            [C.wado, C.wado],
            [C.kitetsu, C.kitetsuSheath],
            [C.shusui, C.shusui],
          ] as const)
        : ([[W.strap, W.sheath]] as const);
    blades.forEach(([hilt, sheath], index) => {
      for (let t = 0; t < 11; t++) {
        const dx = index + Math.floor(t * 0.6);
        art.set(front ? 15 + dx : 8 - dx, 23 + t, t < 3 ? hilt : t === 3 ? C.gold : sheath);
      }
    });
    if (look.waistGear === "swords" && front)
      art.points(
        [
          [4, 16],
          [5, 16],
          [4, 17],
        ],
        C.gold,
      );
  }
  // a staff in the far hand, a glowing orb on top; a lantern on a short pole; put down while the hand is raised or typing
  if (!covered && !b.typing && !b.raising && !b.sit && look.handGear === "staff") {
    const x = front ? 19 : 4,
      shift = b.walk ? (b.step ? -1 : 0) : 0;
    art.rect(x, 3 + shift, 1, 33 - shift, W.wood);
    art.rect(x, 30, 1, 6, W.woodDark);
    ball(art, x + 0.5, 1.5 + shift, 2.4, 2.4, hdTones(W.neonCyan));
    art.set(x - 1, 0 + shift, W.lensShine);
  }
  if (!covered && !b.typing && !b.raising && look.handGear === "lantern") {
    const hand = b.arms.find((arm) => arm.side === (front ? 1 : 0));
    if (hand) {
      const side = front ? 1 : -1,
        x0 = hand.hand.x + (front ? 1 : 0),
        y0 = hand.hand.y;
      (
        [
          [0, 0],
          [1, -1],
          [1, -2],
          [2, -3],
          [2, -4],
          [3, -5],
        ] as const
      ).forEach(([dx, dy], index) => {
        art.set(x0 + side * dx, y0 + dy, index % 2 ? W.woodDark : W.wood);
      });
      const x = x0 + side * 4;
      art.set(x, y0 - 5, W.strap);
      art.rect(x - 1, y0 - 4, 3, 1, W.steelDark);
      art.rect(x - 1, y0 - 3, 3, 3, W.flameCore);
      art.set(x, y0 - 2, W.flame);
      art.rect(x - 1, y0, 3, 1, W.steelDark);
    }
  }
}

/**
 * A pet on the shoulder, the near one from the front, the far one from behind. Painted after the
 * head: it sits beside the cheek, in front of the hair.
 */
export function paintShoulderGear(art: Art, b: Body) {
  const look = b.worn,
    front = b.front;
  if (look.shoulderGear === "parrot") {
    const rows = front
      ? [".rr..", "rwrry", "rkrr.", "grrr.", "ggrr.", "ggrr.", ".bb..", ".b..."]
      : [".rr..", "rrrr.", "rrrr.", "grrr.", "gggr.", "gggr.", ".bb..", "..b.."];
    art.pattern(front ? 1 : 18, 11, rows, {
      r: W.red,
      w: INK.eyeWhite,
      k: INK.pupil,
      y: W.yellow,
      g: W.green,
      b: W.blue,
    });
  }
  if (look.shoulderGear === "cat") {
    const fur = hdTones(W.orange);
    const rows = front
      ? [
          "o...o.",
          "oo.oo.",
          "oosoo.",
          "okook.",
          "owpwo.",
          ".www..",
          "ooooo.",
          "soooo.",
          "s.....",
          "s.....",
          ".s....",
        ]
      : [
          ".o...o",
          ".oo.oo",
          ".ooooo",
          ".ososo",
          ".ooooo",
          "..ooo.",
          ".ooooo",
          ".oooos",
          ".....s",
          ".....s",
          "....s.",
        ];
    art.pattern(front ? 0 : 18, 9, rows, {
      o: fur.base,
      s: fur.shade,
      w: W.white,
      k: INK.pupil,
      p: W.petalPink,
    });
  }
}

/** The flames under a jetpack, flickering with the step, over the outline. */
export function paintGlow(art: Art, b: Body) {
  if (b.worn.backGear !== "jetpack" || b.worn.top === "blanket") return;
  const flame = b.step
    ? ([
        [0, W.flameCore],
        [1, W.flame],
        [2, W.flame],
      ] as const)
    : ([
        [0, W.flameCore],
        [1, W.flame],
      ] as const);
  const nozzles = b.front ? [4, 20] : [7, 8, 15, 16];
  for (const x of nozzles)
    for (const [dy, colour] of flame) art.set(x, (b.front ? 28 : 30) + dy, colour);
}
