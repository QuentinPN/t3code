// Derived from OpenSpace src/room/cozy/home/studio.ts (MIT, see ../../NOTICE): the cosy studio, an
// evening. A bed and its patchwork quilt, a gaming desk with two screens, its LED strip and its
// tower's fans cycling through the colours, a bean bag, fairy lights along the walls, the city at
// sunset through the window, the user's pet asleep on the quilt.
import { HOME_LAYOUT, STUDIO_FURNITURE as F } from "../../model/layouts.ts";
import { ROOM_UNITS as ROOM, WALL_HEIGHT, iso } from "../../model/geometry.ts";
import {
  art,
  cozyDepth,
  ob,
  paintPlanks,
  shadeAlongWalls,
  standingOn,
  type Standing,
} from "../decor.ts";
import { lamp, type CozyTime, type Outside } from "../light.ts";
import { OFFICE_PALETTE as C } from "../palettes/office.ts";
import { HOME_PALETTE as H } from "../palettes/home.ts";
import {
  box,
  fillLeftFace,
  fillRightFace,
  fillTop,
  fillWall,
  onLeftFace,
  patchOnLeftFace,
  tint,
  wallEllipse,
  wallPatch,
  wallPixel,
  wallPoint,
  type PixelGrid,
  type Tones,
} from "../pixels.ts";
import {
  SCREEN_COLOURS,
  cabinet,
  chairBack,
  chairSeat,
  cityLights,
  coloursOf,
  desk,
  hash,
  homeSkyLives,
  hueOf,
  monitor,
  monstera,
  rainbow,
  roundRug,
  screenOf,
  walls,
  webcam,
  type HomeDesign,
  type HomeMotion,
} from "./kit.ts";
import { paintSkyLife, type MotionLayer, type WallRect } from "../ambiances/motion.ts";

const S = H.studio;
const G = S.glow;
const SEAT = { u: 68, v: 28, z: 11 } as const;
const SCREENS = [screenOf(46, 69, 11, 17, 18), screenOf(71, 94, 11, 17, 18)] as const;
const STRIP = rainbow(S.rgbStrip);
const FANS = rainbow(S.rgbFans);
const DIM_BULBS = S.bulbs.map((colour) => tint(colour, 0.55));
const SQUARE = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const;
const CROSS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;
/** Where the pet sleeps, on the quilt. */
const CAT = { u: 42, v: 90, z: 14 } as const;
const garlandAt = (a: number) =>
  Math.round(WALL_HEIGHT - 3 - 5 * Math.sin(Math.PI * (((a - 2) % 30) / 30)));
/** The garland's bulbs, every 6 units along both walls: where, in the room's pixels, and which. */
const BULBS = (["left", "right"] as const).flatMap((wall) =>
  Array.from({ length: ROOM - 4 }, (_, index) => index + 2)
    .filter((a) => a % 6 === 3)
    .map((a) => ({ at: wallPoint(wall, a, garlandAt(a) - 1), tone: a % S.bulbs.length })),
);
const CITY = [
  [23, 27, 40],
  [27, 32, 45],
  [32, 36, 38],
  [36, 41, 48],
  [41, 45, 42],
  [45, 50, 46],
  [50, 54, 39],
  [54, 57, 44],
] as const;

function beanBag(grid: PixelGrid, u: number, v: number, P: Tones) {
  const { x, y } = iso(u, v);
  art(grid, (layer) => {
    layer.ellipse(x + 4, y - 13, 10, 8, P[2]);
    layer.ellipse(x + 3.4, y - 13.6, 9, 7, P[1], [P[2]]);
    layer.ellipse(x + 1, y - 16.5, 4, 2.2, P[0], [P[1]]);
    layer.ellipse(x, y - 6, 15, 7.5, P[2]);
    layer.ellipse(x - 0.6, y - 6.8, 14, 6.5, P[1], [P[2]]);
    layer.ellipse(x - 6, y - 9, 5, 2, P[0], [P[1]]);
    layer.ellipse(x + 2, y - 8.4, 7, 2.6, P[2], [P[1], P[0]]);
    layer.ellipse(x + 2.4, y - 8, 5.6, 1.6, P[1], [P[2]]);
    layer.rect(x - 14, y - 3, 3, 1, P[2]);
    layer.set(x + 9, y - 2, P[2]);
  });
}

function paintWindow(grid: PixelGrid) {
  const wall = "left";
  const W = S.window;
  wallPatch(grid, wall, 20, 60, 28, 72, W.frame);
  wallPatch(grid, wall, 21, 59, 29, 71, W.pane);
  fillWall(
    grid,
    wall,
    23,
    57,
    31,
    69,
    (a, z) => G.sky[Math.min(6, Math.floor((69 - z + ((a + z) & 1) * 0.9) / (38 / 7)))] ?? null,
  );
  wallEllipse(grid, wall, 45, 40, 6, 6, G.sun);
  wallEllipse(grid, wall, 45.6, 40.6, 4, 4, G.sunLight);
  for (const [a, z] of [
    [28, 66],
    [51, 63],
    [34, 60],
    [47, 67],
  ] as const) {
    wallPixel(grid, wall, a, z, G.star);
  }
  for (const [a0, a1, top] of CITY) {
    wallPatch(grid, wall, a0, a1, 31, top, G.city);
    for (let a = a0 + 1; a < a1 - 1; a += 2) {
      for (let z = 33; z < top - 1; z += 3)
        if (hash(a, z) > 0.5) wallPixel(grid, wall, a, z, G.cityWindow);
    }
  }
  wallPatch(grid, wall, 39, 41, 31, 69, W.pane);
  wallPatch(grid, wall, 23, 57, 49, 51, W.pane);
  wallPatch(grid, wall, 23, 57, 48, 49, W.mullionShade);
  const curtain = S.curtain;
  for (const [a0, a1] of [
    [15, 25],
    [55, 65],
  ] as const) {
    for (let a = a0; a < a1; a++) {
      const tone = curtain[(a - a0) % 3 === 2 ? 2 : (a - a0) % 3 === 0 ? 0 : 1];
      const bottom = Math.round(27 + Math.abs(a - (a0 + a1) / 2) * 0.6);
      wallPatch(grid, wall, a, a + 1, bottom, 76, tone);
      wallPixel(grid, wall, a, bottom, curtain[2]);
    }
  }
  wallPatch(grid, wall, 15, 25, 46, 48, S.curtainTie);
  wallPatch(grid, wall, 55, 65, 46, 48, S.curtainTie);
  wallPatch(grid, wall, 13, 67, 76, 78, S.rod);
  wallPatch(grid, wall, 13, 67, 77, 78, S.rodLight);
}

function paintSill(grid: PixelGrid) {
  const W = S.window;
  art(grid, (layer) => box(layer, 0, 6, 19, 61, 26, 3, W.sill, W.sillEdge));
}

/** The nightstand and its lamp. */
function paintNightstand(grid: PixelGrid) {
  cabinet(grid, 2, 13, 57, 67, 14, S.nightstand);
  const { x, y } = iso(7, 62, 14);
  art(grid, (layer) => {
    layer.ellipse(x, y - 1, 4, 1.5, S.lampFoot);
    layer.rect(x - 1, y - 9, 2, 8, S.lampStem);
  });
  art(grid, (layer) => {
    layer.ellipse(x, y - 11, 6.5, 5.5, G.lamp[1]);
    layer.ellipse(x - 1.5, y - 12.5, 4, 3, G.lamp[0], [G.lamp[1]]);
    layer.rect(x - 8, y - 10, 16, 5, null);
    layer.rect(x - 6, y - 10, 13, 1, G.lamp[2]);
  });
}

function paintSlippers(grid: PixelGrid) {
  art(grid, (layer) => {
    const at = iso(60, 106);
    layer.ellipse(at.x - 3, at.y, 3.2, 1.6, S.slippers);
    layer.ellipse(at.x + 4, at.y + 2, 3.2, 1.6, S.slippers);
    layer.set(at.x - 4, at.y - 1, S.slippersLight);
    layer.set(at.x + 3, at.y + 1, S.slippersLight);
  });
}

/** The bean bag and the game pad on it. */
function paintBeanBag(grid: PixelGrid) {
  beanBag(grid, 102, 94, S.beanBag);
  art(grid, (layer) => {
    const at = iso(100, 92);
    layer.rect(at.x - 2, at.y - 11, 7, 2, S.pad);
    layer.set(at.x - 3, at.y - 10, S.pad);
    layer.set(at.x + 5, at.y - 10, S.pad);
    layer.set(at.x - 1, at.y - 11, S.padButtons[0]);
    layer.set(at.x + 3, at.y - 11, S.padButtons[1]);
  });
}

const STANDING: readonly Standing[] = [
  standingOn(paintSill, F.sill),
  standingOn((grid) => monstera(grid, 12, 12, S.pot), F.monstera),
  standingOn(paintDesk, F.desk),
  standingOn(paintNightstand, F.nightstand),
  standingOn(paintBed, F.headboard, F.bed),
  { depth: cozyDepth(60, 106), paint: paintSlippers },
  {
    depth: cozyDepth(SEAT.u, SEAT.v),
    paint: (grid) => chairSeat(grid, SEAT, S.chair, S.chairBase),
  },
  standingOn(paintBeanBag, F.beanBag),
];

function paintBed(grid: PixelGrid) {
  const B = S.bed;
  const Q = S.quilt;
  ob(grid, 0, 4, 70, 106, 0, 26, B.wood, B.woodEdge);
  ob(grid, 4, 52, 70, 106, 0, 7, B.wood);
  ob(grid, 4, 51, 71, 105, 7, 5, B.sheet, B.sheetEdge);
  ob(grid, 6, 17, 73, 87, 12, 3, B.pillow, B.sheetEdge);
  ob(grid, 6, 17, 89, 103, 12, 3, B.pillow, B.sheetEdge);
  const patch = (i: number, j: number) => Q.patches[(i * 3 + j * 2 + ((i * j) % 3)) % 5] ?? Q.seam;
  ob(grid, 19, 53, 69, 107, 5, 9, Q.sides);
  fillTop(grid, 19, 53, 69, 107, 14, (u, v) =>
    (u - 19) % 8 === 0 || (v - 69) % 8 === 0 ? Q.seam : patch((u - 19) >> 3, (v - 69) >> 3),
  );
  fillTop(grid, 19, 22, 69, 107, 14, () => Q.fold);
  fillLeftFace(grid, 107, 19, 53, 5, 14, (a, z) =>
    (a - 19) % 8 === 0 || z === 9 ? Q.seamLeft : tint(patch((a - 19) >> 3, 5), 0.9),
  );
  fillRightFace(grid, 53, 69, 107, 5, 14, (a, z) =>
    (a - 69) % 8 === 0 || z === 9 ? Q.seamRight : tint(patch(5, (a - 69) >> 3), 0.8),
  );
}

/** The two screens, the webcam, the tower and the keyboard. */
function paintPc(grid: PixelGrid) {
  monitor(grid, 46, 69, 11, 17, 18, S.monitor, S.stand);
  monitor(grid, 71, 94, 11, 17, 18, S.monitor, S.stand);
  webcam(grid, 82, 11, 39);
  ob(grid, 97, 107, 4, 16, 17, 24, S.tower, S.towerEdge);
  patchOnLeftFace(grid, 16, 98, 106, 19, 39, G.fan);
  ob(grid, 52, 68, 14, 19, 17, 1, S.keyboard);
  fillTop(grid, 52, 68, 14, 19, 18, (u, v) =>
    u % 2 === 0 && v % 2 === 1 ? (S.keycaps[(u >> 1) % 5] ?? null) : null,
  );
}

function paintDesk(grid: PixelGrid) {
  desk(grid, 38, 108, 2, 22, 17, S.desk, S.legs);
  onLeftFace(grid, 22, 38, 108, 14, G.led);
  art(grid, (layer) => {
    const K = C.cactus;
    const { x, y } = iso(42, 7, 17);
    layer.rect(x - 3, y - 4, 7, 4, K.pot);
    layer.rect(x + 2, y - 4, 2, 4, K.potShade);
    layer.ellipse(x + 0.5, y - 6.5, 3, 2.4, K.body);
    layer.ellipse(x, y - 7, 1.6, 1.2, K.light, [K.body]);
    layer.set(x - 1, y - 9, K.flower);
  });
  paintPc(grid);
  fillTop(grid, 72, 86, 13, 20, 17, () => S.mousePad);
  ob(grid, 78, 81, 15, 18, 17, 1, S.mouse);
  art(grid, (layer) => {
    const T = S.tea;
    const { x, y } = iso(41, 17, 17);
    layer.rect(x - 2, y - 7, 5, 7, T.cup);
    layer.rect(x + 2, y - 7, 1, 7, T.shade);
    layer.rect(x - 2, y - 3, 5, 3, T.tea);
    layer.points(
      [
        [x - 1, y - 2],
        [x + 1, y - 1],
      ],
      T.pearls,
    );
    layer.rect(x - 2, y - 8, 5, 1, T.lid);
    layer.line(x + 1, y - 8, x + 2, y - 12, T.straw);
  });
}

function paintGarland(grid: PixelGrid) {
  for (const wall of ["left", "right"] as const) {
    for (let a = 2; a < ROOM - 2; a++) {
      const z = garlandAt(a);
      wallPixel(grid, wall, a, z, S.garland);
      if ((a - 2) % 30 === 0) wallPixel(grid, wall, a, z + 1, S.garlandKnot);
    }
  }
  for (const {
    at: [x, y],
    tone,
  } of BULBS) {
    grid.rect(x, y, 2, 2, S.bulbs[tone] ?? S.bulbCore);
    grid.set(x, y, S.bulbCore);
  }
}

const OUTSIDE: Outside = {
  mood: "dusk",
  sky: G.sky,
  body: [G.sun, G.sunLight],
  stars: [G.star],
  lights: { on: G.cityWindow, off: G.city },
  shade: [G.city],
};
const GLASS: WallRect = { wall: "left", a0: 23, a1: 57, z0: 31, z1: 69 };
/** Golden clouds over the city at sunset (the lightest of its sky). */
const SKY_LIFE = homeSkyLives(OUTSIDE, { cloud: [G.sky[6], G.sky[5]] });
/** The city's windows left dark as drawn (paintWindow). */
const DARK_WINDOWS = CITY.flatMap(([a0, a1, top]) => {
  const spots: (readonly [number, number])[] = [];
  for (let a = a0 + 1; a < a1 - 1; a += 2)
    for (let z = 33; z < top - 1; z += 3) if (hash(a, z) <= 0.5) spots.push([a, z]);
  return spots;
});

/**
 * The desk's LED strip and the tower's fans cycling through the colours, the fairy lights
 * flickering; the sky passing over the city, its windows lighting up and a star twinkling over it
 * once the sun is down.
 */
const motion: HomeMotion<"led" | "fan" | "bulbs" | "city" | "view"> = {
  masks: {
    led: [G.led],
    fan: [G.fan],
    bulbs: [...S.bulbs, S.bulbCore],
    city: [G.city],
  },
  paint({ led, fan, bulbs, city, view }, _air, frame, time: CozyTime) {
    for (let a = 38; a < 108; a++)
      onLeftFace(led, 22, a, a + 1, 14, hueOf(STRIP, a * 6 + frame * 14));
    paintFans(fan, frame);
    BULBS.forEach(({ at: [x, y], tone }, index) => {
      if (((frame >> 2) + index * 3) % 9 !== 0) return;
      const dim = DIM_BULBS[tone] ?? S.bulbCore;
      for (const [dx, dy] of SQUARE) bulbs.set(x + dx, y + dy, dim);
    });
    paintSkyLife(view, GLASS, SKY_LIFE[time], frame, 11);
    if (time === "day") return;
    cityLights(city, "left", DARK_WINDOWS, 1, G.cityWindow, frame);
    if ((frame >> 3) % 3 !== 0) return;
    const [x, y] = wallPoint("left", 28, 66);
    for (const [dx, dy] of CROSS) view.set(x + dx, y + dy, G.star);
  },
};

function paintFans(fan: MotionLayer, frame: number) {
  for (const cz of [34, 25]) {
    for (let a = 98; a < 106; a++) {
      for (let z = cz - 4; z <= cz + 4; z++) {
        const da = a + 0.5 - 102;
        const dz = z + 0.5 - cz;
        const distance = Math.hypot(da, dz);
        if (Math.abs(distance - 2.9) < 0.75) {
          const hue = Math.atan2(dz, da) * 57 + frame * 24 + cz * 5;
          onLeftFace(fan, 16, a, a + 1, z, hueOf(FANS, hue));
        } else if (distance < 1) onLeftFace(fan, 16, a, a + 1, z, S.fanHub);
      }
    }
  }
}

export const studio: HomeDesign = {
  id: "studio",
  layout: HOME_LAYOUT,
  lighting: {
    ambient: [0.76, 0.68, 0.8],
    lamps: [
      lamp(7, 62, 20, [0.62, 0.4, 0.18], 52, 0.6, 3),
      lamp(70, 11, 30, [0.16, 0.24, 0.48], 48, 0.6, 3),
      lamp(58, 0, 44, [0.26, 0.06, 0.24], 22, 0.7, 2),
      lamp(88, 0, 44, [0.06, 0.2, 0.26], 22, 0.7, 2),
      lamp(18, 40, 0, [0.3, 0.16, 0.12], 46, 0.6, 3),
    ],
  },
  outside: OUTSIDE,
  glass: GLASS,
  glow: [
    ...coloursOf(G),
    ...SCREEN_COLOURS,
    ...S.bulbs,
    ...DIM_BULBS,
    S.bulbCore,
    S.fanHub,
    ...STRIP,
    ...FANS,
  ],
  screens: SCREENS,
  call: { screen: SCREENS[1], ua: SCREENS[1].ua, columns: 2, rows: 2 },
  petBed: CAT,
  festiveSpot: { u: 118, v: 30 },
  pc: paintPc,
  treat: { u: 44, v: 16, z: 17 },
  motion,
  clock: { wall: "right", a: 30, z: 68, radius: 6 },
  paint(grid) {
    paintPlanks(grid, {
      tones: S.planks,
      seam: S.plankSeam,
      joint: S.plankJoint,
      width: 4,
      length: 52,
    });
    shadeAlongWalls(grid);
    roundRug(grid, 64, 72, 34, 17, S.rug, S.rugDots);
    const W = S.wall;
    walls(grid, W.left, W.right, W.cap);
    for (const wall of ["left", "right"] as const) {
      const dot = wall === "left" ? W.dotLeft : W.dotRight;
      fillWall(grid, wall, 0, ROOM, 6, WALL_HEIGHT - 3, (a, z) =>
        ((a % 14 === 4 || a % 14 === 5) && z % 14 === 6) ||
        ((a % 14 === 11 || a % 14 === 12) && z % 14 === 13)
          ? dot
          : null,
      );
      wallPatch(grid, wall, 0, ROOM, 0, 5, W.skirting);
      wallPatch(grid, wall, 0, ROOM, 4, 5, W.skirtingTop);
      wallPatch(grid, wall, 0, ROOM, 0, 1, W.skirtingFoot);
    }
    paintWindow(grid);
    paintGarland(grid);
    const P = S.poster;
    wallPatch(grid, "right", 110, 126, 42, 68, P.frame);
    wallPatch(grid, "right", 111, 125, 43, 67, P.sky);
    wallEllipse(grid, "right", 118, 56, 4.5, 4.5, P.planet);
    wallEllipse(grid, "right", 117.3, 56.8, 3, 3, P.planetLight);
    for (let a = 112; a < 125; a++) {
      const z = Math.round(56 - (a - 118) * 0.3);
      if (Math.abs(a - 118) > 3) wallPixel(grid, "right", a, z, P.ring);
    }
    for (const [a, z] of [
      [113, 64],
      [122, 62],
      [114, 49],
      [123, 47],
      [120, 65],
    ] as const) {
      wallPixel(grid, "right", a, z, P.stars);
    }
    wallPatch(grid, "right", 113, 123, 45, 46, P.band);
  },
  standing: STANDING,
  chairBack: (grid) => chairBack(grid, SEAT, S.chairBack, S.chairBase),
};
