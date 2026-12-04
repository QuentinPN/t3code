// Derived from OpenSpace src/room/cozy/ambiance/office.ts (MIT, see ../../NOTICE): the offices.
// Cream walls with a wainscot, honey planks, a window with lavender curtains, hanging plants, a
// monstera with a little face, the couch with its star pillow, the coffee counter and its donuts,
// the water cooler, the whiteboard, a pink rug, pastel drawers, white desks with their screens.
import { iso } from "../../model/geometry.ts";
import { PROJECT_LAYOUT } from "../../model/layouts.ts";
import {
  OFFICE_POT,
  OFFICE_GLASS,
  OFFICE_WINDOW,
  ROOM_CLOCK,
  art,
  mug,
  ob,
  paintCouch,
  paintCouchArm,
  paintDoor,
  paintDoormat,
  paintDrawers,
  paintFloor,
  paintHangingPlant,
  paintLamp,
  paintMonstera,
  paintWalls,
  paintWindow,
  standing,
  succulent,
  type Drawers,
  type Topper,
} from "../decor.ts";
import { SKY_GLOW } from "../light.ts";
import { OFFICE_PALETTE as C } from "../palettes/office.ts";
import {
  onLeftFace,
  patchOnLeftFace,
  wallPatch,
  wallPoint,
  type Painter,
  type PixelGrid,
} from "../pixels.ts";
import type { AmbianceDesign } from "./index.ts";
import { COUCH, DOOR } from "./plan.ts";

const paintWhiteboard: Painter = (grid) => {
  const wall = "right";
  const B = C.whiteboard;
  wallPatch(grid, wall, 74, 122, 46, 86, B.frame);
  wallPatch(grid, wall, 75, 121, 47, 85, B.frameLight);
  wallPatch(grid, wall, 77, 119, 49, 83, B.surface);
  wallPatch(grid, wall, 77, 119, 49, 50, B.surfaceTop);
  for (const [a0, a1, z, ink] of [
    [80, 96, 78, 0],
    [80, 104, 75, 0],
    [80, 90, 72, 1],
    [92, 100, 72, 2],
    [80, 94, 69, 2],
  ] as const) {
    wallPatch(grid, wall, a0, a1, z, z + 1, B.ink[ink]);
  }
  for (const [a, height, ink] of [
    [100, 6, 0],
    [104, 10, 1],
    [108, 14, 3],
    [112, 9, 2],
  ] as const) {
    wallPatch(grid, wall, a, a + 3, 54, 54 + height, B.ink[ink]);
  }
  wallPatch(grid, wall, 98, 117, 53, 54, B.grey);
  wallPatch(grid, wall, 80, 88, 58, 59, B.grey);
  wallPatch(grid, wall, 80, 92, 61, 62, B.grey);
  ob(grid, 76, 120, 0, 4, 44, 2, B.tray);
  for (const [a, ink] of [
    [86, 1],
    [90, 0],
    [94, 2],
  ] as const) {
    ob(grid, a, a + 3, 0, 3, 46, 1, [B.ink[ink], B.inkShade[ink], B.inkShade[ink]]);
  }
  const [x, y] = wallPoint(wall, 114, 82);
  art(grid, (layer) => {
    layer.pattern(
      x - 4,
      y - 4,
      ["....y....", "...yyy...", "yyyyyyyyy", ".yyyyyyy.", "..yyyyy..", ".yyy.yyy.", ".yy...yy."],
      { y: B.star },
    );
    layer.points(
      [
        [x, y - 2],
        [x - 1, y - 1],
        [x - 2, y],
      ],
      B.starLight,
    );
  });
  art(grid, (layer) => {
    layer.pattern(x + 7, y - 2, [".rr.rr", "rrrrrr", "rrrrrr", ".rrrr.", "..rr.."], {
      r: B.heart,
    });
    layer.set(x + 8, y - 1, B.heartLight);
  });
};

function paintRug(grid: PixelGrid) {
  const R = C.rug;
  const { x, y } = iso(52, 96);
  grid.ellipse(x, y + 1, 31, 15.5, R.edgeShade);
  grid.ellipse(x, y, 31, 15.5, R.edge);
  grid.ellipse(x, y, 30, 14.6, R.base);
  grid.ellipse(x, y, 25, 12, R.ring);
  grid.ellipse(x, y, 18, 8.6, R.middle);
  for (let index = 0; index < 28; index++) {
    const angle = (index / 28) * Math.PI * 2;
    grid.set(
      Math.round(x + Math.cos(angle) * 27.5),
      Math.round(y + Math.sin(angle) * 13.2),
      R.dots,
    );
  }
  for (let index = 0; index < 20; index++) {
    const angle = (index / 20) * Math.PI * 2;
    grid.set(Math.round(x + Math.cos(angle) * 18.5), Math.round(y + Math.sin(angle) * 8.9), R.base);
  }
  grid.pattern(x - 3, y - 2, [".p.p.", "ppppp", ".ppp.", "..p.."], { p: R.heart });
}

/** The coffee counter along the right wall, between the back desks and the wall. */
export const COUNTER = { u0: 33, u1: 71, v0: 0, v1: 15 } as const;

function paintCounter(grid: PixelGrid) {
  const K = C.counter;
  ob(grid, 34, 70, 0, 14, 0, 20, K.body);
  for (const [a0, a1] of [
    [36, 51],
    [53, 68],
  ] as const) {
    patchOnLeftFace(grid, 14, a0, a1, 3, 4, K.panel);
    patchOnLeftFace(grid, 14, a0, a1, 17, 18, K.panel);
    patchOnLeftFace(grid, 14, a0, a0 + 1, 3, 18, K.panel);
    patchOnLeftFace(grid, 14, a1 - 1, a1, 3, 18, K.panel);
    patchOnLeftFace(grid, 14, a0 + 1, a1 - 1, 16, 17, K.panelLight);
  }
  patchOnLeftFace(grid, 14, 48, 50, 9, 11, K.knob);
  patchOnLeftFace(grid, 14, 55, 57, 9, 11, K.knob);
  ob(grid, 33, 71, 0, 15, 20, 2, K.top, K.topEdge);
  ob(grid, 38, 48, 2, 10, 22, 16, K.machine, K.machineEdge);
  patchOnLeftFace(grid, 10, 40, 46, 26, 34, K.machineFace);
  onLeftFace(grid, 10, 44, 45, 35, K.red);
  onLeftFace(grid, 10, 41, 42, 35, K.green);
  patchOnLeftFace(grid, 10, 42, 44, 31, 33, K.nozzle);
  art(grid, (layer) => {
    const { x, y } = iso(44, 12, 22);
    layer.rect(x - 2, y - 4, 4, 4, K.cup);
    layer.rect(x + 1, y - 4, 1, 4, K.cupShade);
    layer.rect(x - 2, y - 4, 4, 1, K.coffee);
  });
  art(grid, (layer) => {
    const { x, y } = iso(61, 7, 22);
    layer.ellipse(x, y - 1, 9, 3.4, K.plate);
    layer.ellipse(x, y - 1, 7, 2.4, K.plateShade);
    for (const [dx, dy, icing] of [
      [-4, -3, 0],
      [3, -3, 1],
      [0, -6, 0],
    ] as const) {
      layer.ellipse(x + dx, y + dy, 3.2, 2.2, K.donut);
      layer.ellipse(x + dx, y + dy - 0.6, 2.8, 1.6, K.icing[icing]);
      layer.set(x + dx, y + dy - 1, K.donutHole);
      layer.set(x + dx - 2, y + dy - 1, K.sprinkles[0]);
      layer.set(x + dx + 1, y + dy - 2, K.sprinkles[1]);
      layer.set(x + dx + 2, y + dy - 1, K.sprinkles[2]);
    }
  });
}

/** The water cooler, in the back right corner. */
export const COOLER = { u: 114, v: 2, width: 12 } as const;

function paintCooler(grid: PixelGrid) {
  const K = C.cooler;
  const { u, v, width } = COOLER;
  const front = v + width;
  ob(grid, u, u + width, v, front, 0, 22, K.body, K.edge);
  patchOnLeftFace(grid, front, u + 2, u + 10, 8, 9, K.slot);
  patchOnLeftFace(grid, front, u + 2, u + 10, 9, 10, K.slotShade);
  patchOnLeftFace(grid, front, u + 3, u + 5, 13, 15, K.hot);
  patchOnLeftFace(grid, front, u + 7, u + 9, 13, 15, K.cold);
  art(grid, (layer) => {
    const { x, y } = iso(u + 6, v + 6, 22);
    layer.rect(x - 2, y - 3, 5, 3, K.neck);
    layer.ellipse(x + 0.5, y - 9, 6, 6.5, K.water);
    layer.ellipse(x - 0.2, y - 9.8, 5, 5.4, K.waterLight, [K.water]);
    layer.rect(x - 3, y - 15, 7, 3, K.waterLight);
    layer.rect(x + 2, y - 15, 2, 3, K.water);
    layer.rect(x - 1, y - 18, 3, 3, K.cap);
    layer.points(
      [
        [x - 3, y - 12],
        [x - 3, y - 11],
        [x - 4, y - 10],
        [x - 4, y - 9],
        [x - 4, y - 8],
      ],
      K.glint,
    );
    layer.rect(x - 5, y - 8, 11, 1, K.cap);
  });
}

const cactus: Topper = (layer, x, y) => {
  const K = C.cactus;
  layer.rect(x - 3, y - 4, 7, 4, K.pot);
  layer.rect(x + 2, y - 4, 2, 4, K.potShade);
  layer.ellipse(x + 0.5, y - 7, 2.6, 3.4, K.body);
  layer.ellipse(x, y - 8, 1.4, 2.2, K.light, [K.body]);
  layer.set(x + 1, y - 11, K.flower);
  layer.set(x, y - 11, K.flower);
  layer.set(x + 1, y - 12, K.flowerLight);
};

const books: Topper = (layer, x, y) => {
  const B = C.books;
  layer.rect(x - 5, y - 3, 10, 3, B.blue);
  layer.rect(x - 5, y - 1, 10, 1, B.blueShade);
  layer.rect(x - 4, y - 6, 9, 3, B.red);
  layer.rect(x - 4, y - 4, 9, 1, B.redShade);
  layer.set(x - 4, y - 5, B.page);
  layer.set(x - 5, y - 2, B.page);
  layer.rect(x - 3, y - 9, 6, 3, B.yellow);
  layer.rect(x - 3, y - 7, 6, 1, B.yellowShade);
};

export const MONSTERA = { u: 12, v: 12 } as const;
export const LAMP = { u: 10, v: 100 } as const;

export const DRAWERS = [
  {
    u0: 78,
    u1: 90,
    v0: 2,
    v1: 12,
    height: 22,
    tones: C.drawer.lemon,
    face: "left",
    topper: cactus,
  },
  { u0: 2, u1: 14, v0: 82, v1: 96, height: 18, tones: C.drawer.mint, face: "right", topper: books },
] as const satisfies readonly Drawers[];

export const office: AmbianceDesign = {
  id: "office",
  layout: PROJECT_LAYOUT,
  deskStyle: {
    top: C.desk,
    topEdge: C.deskEdge,
    leg: C.leg,
    drawers: [C.drawer.mint, C.drawer.pink],
    monitor: C.monitor,
    monitorEdge: C.monitorEdge,
    stand: C.stand,
    vents: C.vents,
    keyboard: C.keyboard,
    key: C.key,
    seats: C.chair.seats,
    chairBase: C.chair.base,
    chairPole: C.chair.pole,
    backThing: mug,
    sideThing: succulent,
  },
  paintCouch: (grid) => paintCouch(grid, COUCH),
  paintCouchArm: (grid) => paintCouchArm(grid, COUCH),
  paintDoor: (grid) => paintDoor(grid, DOOR),
  paintBoard: paintWhiteboard,
  clock: ROOM_CLOCK,
  paintRoom(grid, time) {
    paintFloor(grid);
    paintWalls(grid);
    paintWindow(grid, time);
  },
  dress(grid) {
    paintHangingPlant(grid, wallPoint("right", 22, 100), 26, 6);
    paintHangingPlant(grid, wallPoint("left", 121, 100), 16, -2);
    paintRug(grid);
    paintDoormat(grid, DOOR);
  },
  standing: [
    standing(MONSTERA.u, MONSTERA.u, MONSTERA.v, MONSTERA.v, (grid) =>
      paintMonstera(grid, MONSTERA.u, MONSTERA.v, OFFICE_POT),
    ),
    standing(COUNTER.u0, COUNTER.u1, COUNTER.v0, COUNTER.v1, paintCounter),
    standing(COOLER.u, COOLER.u + COOLER.width, COOLER.v, COOLER.v + COOLER.width, paintCooler),
    ...DRAWERS.map((drawers) =>
      standing(drawers.u0, drawers.u1, drawers.v0, drawers.v1, (grid) =>
        paintDrawers(grid, drawers),
      ),
    ),
    standing(LAMP.u, LAMP.u, LAMP.v, LAMP.v, (grid) => paintLamp(grid, LAMP)),
  ],
  light: { lamp: LAMP, glow: [C.counter.red, C.counter.green], sky: SKY_GLOW },
  glass: OFFICE_GLASS,
  motion: OFFICE_WINDOW,
};
