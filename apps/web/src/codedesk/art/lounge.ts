// Derived from OpenSpace src/room/cozy/lounge-art.ts (MIT, see ../NOTICE), without its arcade: the
// lounge, where threads put to rest nap. The project rooms' walls, floor, window, door and clock, a
// sage sofa under the window, a peach loveseat on the right wall, a bookshelf by a floor lamp, a
// coffee table on a mint rug, three beanbags, a tea corner, a plant, pictures and hanging plants.
import type { Festival } from "../model/festivals.ts";
import { iso } from "../model/geometry.ts";
import { LOUNGE_LAYOUT } from "../model/layouts.ts";
import { paintClockFace } from "./clock.ts";
import {
  ROOM_CLOCK,
  art,
  couchArmDepth,
  ob,
  paintCouch,
  paintCouchArm,
  paintDoor,
  paintDoormat,
  paintFloor,
  paintHangingPlant,
  paintLamp,
  paintMonstera,
  paintWalls,
  paintWindow,
  standing,
  type Standing,
} from "./decor.ts";
import { LOUNGE_FESTIVE_SPOT, festiveStanding, paintFestiveWalls } from "./festive.ts";
import type { CozyTime } from "./light.ts";
import { OFFICE_PALETTE as C } from "./palettes/office.ts";
import {
  onRightFace,
  patchOnLeftFace,
  patchOnRightFace,
  roomGrid,
  tint,
  wallPatch,
  wallPixel,
  wallPoint,
  type PixelGrid,
  type Tones,
} from "./pixels.ts";

const L = C.lounge;
const [LEFT_SOFA, RIGHT_SOFA] = LOUNGE_LAYOUT.couches;
const BOOKSHELF = { u0: 0, u1: 11, v0: 2, v1: 16, height: 54 } as const;
const LAMP = { u: 15, v: 9 } as const;
const RUG = { u: 52, v: 54 } as const;
const TABLE = { u0: 42, u1: 62, v0: 45, v1: 63 } as const;
const TEA = { u0: 103, u1: 126, v0: 0, v1: 14 } as const;
/** Where OpenSpace's arcade stands: a plant here. */
const PLANT = { u: 95, v: 7 } as const;
const BEANBAGS = [
  { u: 50, v: 78, tones: C.chair.seats[0] },
  { u: 80, v: 52, tones: C.chair.seats[1] },
  { u: 76, v: 80, tones: C.chair.seats[2] },
] as const;

function paintBookshelf(grid: PixelGrid) {
  const { u0, u1, v0, v1, height } = BOOKSHELF;
  const B = C.books;
  ob(grid, u0, u1, v0, v1, 0, height, L.shelf, L.shelfEdge);
  const colours = [
    B.blue,
    B.red,
    B.yellow,
    C.drawer.mint[1],
    C.drawer.lilac[1],
    B.blueShade,
    C.drawer.pink[1],
  ];
  for (let shelf = 0; shelf < 4; shelf++) {
    const z0 = 3 + shelf * 13;
    patchOnRightFace(grid, u1, v0 + 2, v1 - 2, z0, z0 + 10, L.shelfBack);
    for (let v = v0 + 2, index = shelf * 3; v < v1 - 2; index++) {
      const width = 1 + ((index * 5) % 3);
      const tall = 6 + ((index * 7) % 4);
      if ((index * 11) % 9 === 4) {
        v += 2;
        continue;
      }
      patchOnRightFace(
        grid,
        u1,
        v,
        Math.min(v1 - 2, v + width),
        z0,
        z0 + tall,
        colours[index % colours.length] ?? B.blue,
      );
      v += width + 1;
    }
    onRightFace(grid, u1, v0 + 1, v1 - 1, z0 - 1, L.shelf[2]);
  }
}

function paintCoffeeTable(grid: PixelGrid) {
  const { u0, u1, v0, v1 } = TABLE;
  for (const [u, v] of [
    [u0 + 1, v0 + 1],
    [u1 - 3, v0 + 1],
    [u0 + 1, v1 - 3],
    [u1 - 3, v1 - 3],
  ] as const) {
    ob(grid, u, u + 2, v, v + 2, 0, 9, L.tableLeg);
  }
  ob(grid, u0, u1, v0, v1, 9, 3, L.table, L.tableEdge);
  ob(grid, u0 + 6, u0 + 14, v0 + 5, v0 + 11, 12, 3, L.console);
  patchOnLeftFace(grid, v0 + 11, u0 + 8, u0 + 10, 13, 14, C.led);
  art(grid, (layer) => {
    for (const [du, dv, colour] of [
      [2, 14, L.padLeft],
      [14, 13, L.padRight],
    ] as const) {
      const { x, y } = iso(u0 + du, v0 + dv, 12);
      layer.rect(x - 3, y - 2, 7, 3, colour);
      layer.set(x - 3, y - 2, null);
      layer.set(x + 3, y - 2, null);
      layer.set(x + 1, y - 1, L.padButton);
      layer.set(x - 2, y - 1, tint(colour, 0.8));
    }
  });
  art(grid, (layer) => {
    const { x, y } = iso(u1 - 4, v0 + 4, 12);
    layer.rect(x - 2, y - 4, 4, 4, C.counter.cup);
    layer.rect(x + 1, y - 4, 1, 4, C.counter.cupShade);
    layer.rect(x - 2, y - 4, 4, 1, L.tea.teapotShade);
  });
}

function paintBeanbag(grid: PixelGrid, u: number, v: number, tones: Tones) {
  const { x, y } = iso(u, v);
  art(grid, (layer) => {
    layer.ellipse(x, y - 4, 11, 7, tones[2]);
    layer.ellipse(x - 1, y - 6, 10, 6, tones[1], [tones[2]]);
    layer.ellipse(x - 3, y - 8, 5, 3, tones[0], [tones[1]]);
    layer.ellipse(x + 1, y - 6, 5, 2.4, tint(tones[1], 0.92), [tones[1], tones[0]]);
  });
}

function paintTeaCorner(grid: PixelGrid) {
  const { u0, u1, v0, v1 } = TEA;
  const K = C.counter;
  const T = L.tea;
  ob(grid, u0, u1, v0, v1, 0, 20, K.body);
  for (const [a0, a1] of [
    [u0 + 2, u0 + 11],
    [u0 + 13, u1 - 2],
  ] as const) {
    patchOnLeftFace(grid, v1, a0, a1, 3, 4, K.panel);
    patchOnLeftFace(grid, v1, a0, a1, 17, 18, K.panel);
    patchOnLeftFace(grid, v1, a0, a0 + 1, 3, 18, K.panel);
    patchOnLeftFace(grid, v1, a1 - 1, a1, 3, 18, K.panel);
  }
  ob(grid, u0 - 1, u1, v0, v1 + 1, 20, 2, K.top, K.topEdge);
  ob(grid, u0 + 3, u0 + 9, v0 + 3, v0 + 9, 22, 8, T.kettle);
  art(grid, (layer) => {
    const { x, y } = iso(u0 + 6, v0 + 9, 26);
    layer.points(
      [
        [x - 1, y],
        [x - 2, y + 1],
        [x - 3, y + 1],
      ],
      T.spout,
    );
    const top = iso(u0 + 6, v0 + 6, 30);
    layer.rect(top.x - 2, top.y - 2, 4, 1, T.spout);
    layer.rect(top.x - 3, top.y - 1, 1, 2, T.spout);
    layer.rect(top.x + 2, top.y - 1, 1, 2, T.spout);
  });
  art(grid, (layer) => {
    const { x, y } = iso(u0 + 15, v0 + 7, 22);
    layer.ellipse(x, y - 3, 4.5, 3.4, T.teapot);
    layer.ellipse(x + 1, y - 2, 3, 2, T.teapotShade, [T.teapot]);
    layer.rect(x - 2, y - 7, 4, 1, T.lid);
    layer.set(x, y - 8, T.lid);
    layer.points(
      [
        [x - 5, y - 3],
        [x - 6, y - 4],
        [x - 7, y - 5],
      ],
      T.teapot,
    );
    layer.points(
      [
        [x + 5, y - 4],
        [x + 6, y - 3],
        [x + 5, y - 2],
      ],
      T.teapotShade,
    );
  });
  for (const [du, dv] of [
    [19, 10],
    [22, 6],
  ] as const) {
    art(grid, (layer) => {
      const { x, y } = iso(u0 + du, v0 + dv, 22);
      layer.rect(x - 1, y - 3, 3, 3, C.counter.cup);
      layer.set(x + 1, y - 3, C.counter.cupShade);
      layer.set(x, y - 3, C.mug.coffee);
    });
  }
  art(grid, (layer) => {
    const { x, y } = iso(u1 - 3, v0 + 3, 22);
    layer.rect(x - 2, y - 6, 5, 6, T.jar);
    layer.rect(x - 2, y - 7, 5, 1, C.counter.knob);
    layer.set(x - 1, y - 3, T.cookie);
    layer.set(x + 1, y - 2, T.cookie);
    layer.set(x, y - 5, T.cookie);
  });
  wallPatch(grid, "right", u0 + 2, u1 - 2, 50, 52, L.shelf[1]);
  wallPatch(grid, "right", u0 + 2, u1 - 2, 51, 52, L.shelfEdge);
  for (const [a, colour] of [
    [u0 + 5, C.mug.body],
    [u0 + 11, C.drawer.mint[1]],
    [u0 + 17, C.drawer.lemon[1]],
  ] as const) {
    wallPatch(grid, "right", a, a + 4, 52, 56, colour);
    wallPixel(grid, "right", a + 4, 54, colour);
  }
}

function paintPictures(grid: PixelGrid) {
  const P = L.picture;
  const wall = "right";
  wallPatch(grid, wall, 34, 48, 44, 60, C.outline);
  wallPatch(grid, wall, 35, 47, 45, 59, P.frame);
  wallPatch(grid, wall, 36, 46, 46, 58, P.sky);
  wallPatch(grid, wall, 36, 46, 46, 50, P.hill);
  wallPatch(grid, wall, 40, 46, 46, 52, P.hillShade);
  wallPatch(grid, wall, 37, 39, 54, 56, P.sun);
  wallPatch(grid, wall, 66, 80, 44, 58, C.outline);
  wallPatch(grid, wall, 67, 79, 45, 57, P.frameLight);
  wallPatch(grid, wall, 68, 78, 46, 56, P.mat);
  const [x, y] = wallPoint(wall, 73, 53);
  art(grid, (layer) =>
    layer.pattern(x - 2, y - 1, ["hh.hh", "hhhhh", ".hhh.", "..h.."], { h: P.heart }),
  );
}

function paintRug(grid: PixelGrid) {
  const R = L.rug;
  const { x, y } = iso(RUG.u, RUG.v);
  grid.ellipse(x, y + 1, 36, 18, R.edgeShade);
  grid.ellipse(x, y, 36, 18, R.edge);
  grid.ellipse(x, y, 35, 17, R.base);
  grid.ellipse(x, y, 28, 13.6, R.ring);
  grid.ellipse(x, y, 20, 9.6, R.middle);
  for (let index = 0; index < 24; index++) {
    const angle = (index / 24) * Math.PI * 2;
    grid.set(
      Math.round(x + Math.cos(angle) * 31.5),
      Math.round(y + Math.sin(angle) * 15.2),
      index % 2 ? R.dots : R.leaf,
    );
  }
}

const PLANT_POT = {
  light: C.drawer.lilac[0],
  base: C.drawer.lilac[1],
  shade: C.drawer.lilac[2],
  rim: tint(C.drawer.lilac[1], 0.92),
  face: false,
};

/** The lounge before its light: `back`, the sofas' front arms apart, and what stands on its floor. */
export function loungeLayers(time: CozyTime, festival: Festival | null) {
  const back = roomGrid();
  const door = LOUNGE_LAYOUT.door;
  paintFloor(back);
  paintWalls(back);
  paintWindow(back, time);
  if (door) paintDoor(back, door);
  paintPictures(back);
  paintClockFace(back, ROOM_CLOCK);
  if (festival) paintFestiveWalls(back, festival);
  paintHangingPlant(back, wallPoint("right", 96, 100), 24, 4);
  paintHangingPlant(back, wallPoint("left", 121, 100), 16, -2);
  paintRug(back);
  if (door) paintDoormat(back, door);
  const floor: Standing[] = [
    standing(BOOKSHELF.u0, BOOKSHELF.u1, BOOKSHELF.v0, BOOKSHELF.v1, paintBookshelf),
    standing(LAMP.u, LAMP.u, LAMP.v, LAMP.v, (grid) => paintLamp(grid, LAMP)),
    standing(TABLE.u0, TABLE.u1, TABLE.v0, TABLE.v1, paintCoffeeTable),
    standing(TEA.u0, TEA.u1, TEA.v0, TEA.v1, paintTeaCorner),
    standing(PLANT.u, PLANT.u, PLANT.v, PLANT.v, (grid) =>
      paintMonstera(grid, PLANT.u, PLANT.v, PLANT_POT),
    ),
    ...BEANBAGS.map(({ u, v, tones }) =>
      standing(u, u, v, v, (grid) => paintBeanbag(grid, u, v, tones)),
    ),
  ];
  // In front of whoever walks behind it.
  const pieces: Standing[] = festiveStanding(festival, LOUNGE_FESTIVE_SPOT);
  if (LEFT_SOFA) {
    floor.push(
      standing(
        LEFT_SOFA.u,
        LEFT_SOFA.u + LEFT_SOFA.depth,
        LEFT_SOFA.v,
        LEFT_SOFA.v + LEFT_SOFA.length,
        (grid) => paintCouch(grid, LEFT_SOFA, L.sage, 3, 23),
      ),
    );
    pieces.push({
      depth: couchArmDepth(LEFT_SOFA),
      paint: (grid) => paintCouchArm(grid, LEFT_SOFA, L.sage),
    });
  }
  if (RIGHT_SOFA) {
    floor.push(
      standing(
        RIGHT_SOFA.u,
        RIGHT_SOFA.u + RIGHT_SOFA.length,
        RIGHT_SOFA.v,
        RIGHT_SOFA.v + RIGHT_SOFA.depth,
        (grid) => paintCouch(grid, RIGHT_SOFA, L.peach, 2, 28),
      ),
    );
    pieces.push({
      depth: couchArmDepth(RIGHT_SOFA),
      paint: (grid) => paintCouchArm(grid, RIGHT_SOFA, L.peach),
    });
  }
  floor.sort((a, b) => a.depth - b.depth);
  for (const { paint } of floor) paint(back);
  return { back, floor, pieces, lamp: LAMP, shining: [C.led] };
}
