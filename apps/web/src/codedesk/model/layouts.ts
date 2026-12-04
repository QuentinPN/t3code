// Derived from OpenSpace src/room/cozy/ambiance/office.ts, cozy/lounge.ts, cozy/decor.ts (DOOR)
// and cozy/home/studio.ts (MIT, see ../NOTICE): where things stand, people sit and the door is.
import {
  around,
  couchFootprint,
  deskPlace,
  onCouchAt,
  type Couch,
  type Desk,
  type Footprint,
  type Place,
} from "./geometry.ts";

/** A doorway on the left wall, from `a0` to `a1` along it. */
export interface DoorSpot {
  readonly a0: number;
  readonly a1: number;
  readonly height: number;
}

export interface RoomLayout {
  /** What people walk round. Chairs and couches are not in it: their tiles are seats. */
  readonly furniture: readonly Footprint[];
  /** Characters' seats, numbered as the office plan numbers them. */
  readonly seats: readonly Place[];
  /** Where the user may sit; at home the first one is their desk. */
  readonly spots: readonly Place[];
  readonly desks: readonly Desk[];
  readonly couches: readonly Couch[];
  readonly door: DoorSpot | null;
}

const DOOR: DoorSpot = { a0: 102, a1: 122, height: 62 };
const DESK_HEIGHT = 36;
const COUCH_HEIGHT = 20;

const deskFootprint = (desk: Desk): Footprint =>
  desk.kind === "back"
    ? { u0: desk.u, u1: desk.u + desk.length, v0: desk.v, v1: desk.v + 14, height: DESK_HEIGHT }
    : { u0: desk.u, u1: desk.u + 14, v0: desk.v, v1: desk.v + desk.length, height: DESK_HEIGHT };

const PROJECT_DESKS: readonly Desk[] = [
  { kind: "back", u: 30, v: 24, length: 36 },
  { kind: "back", u: 70, v: 24, length: 36 },
  { kind: "side", u: 104, v: 57, length: 30 },
  { kind: "side", u: 104, v: 90, length: 30 },
];
const PROJECT_COUCH: Couch = { u: 0, v: 34, depth: 18, length: 44 };
const COOLER = { u: 114, v: 2, width: 12 } as const;
/** What a project room's desks and couch stand on: every ambiance keeps them where they are. */
const PROJECT_PLAN: readonly Footprint[] = [
  couchFootprint(PROJECT_COUCH, COUCH_HEIGHT),
  ...PROJECT_DESKS.map(deskFootprint),
];

export const PROJECT_LAYOUT: RoomLayout = {
  furniture: [
    around(12, 12, 6, 40),
    { u0: 33, u1: 71, v0: 0, v1: 15, height: 38 },
    {
      u0: COOLER.u,
      u1: COOLER.u + COOLER.width,
      v0: COOLER.v,
      v1: COOLER.v + COOLER.width,
      height: 40,
    },
    { u0: 78, u1: 90, v0: 2, v1: 12, height: 34 },
    { u0: 2, u1: 14, v0: 82, v1: 96, height: 30 },
    around(10, 100, 3, 50),
    ...PROJECT_PLAN,
  ],
  seats: PROJECT_DESKS.map(deskPlace),
  spots: [
    { u: 12, v: 42, direction: "down-right", lift: 9 },
    { u: 12, v: 66, direction: "down-right", lift: 9 },
  ],
  desks: PROJECT_DESKS,
  couches: [PROJECT_COUCH],
  door: DOOR,
};

/** A project room's plan with an ambiance's own `furniture` standing round its desks and couch. */
export const projectLayoutWith = (furniture: readonly Footprint[]): RoomLayout => ({
  ...PROJECT_LAYOUT,
  furniture: [...furniture, ...PROJECT_PLAN],
});

const LOUNGE_COUCHES: readonly [Couch, Couch] = [
  { u: 0, v: 16, depth: 18, length: 84 },
  { u: 18, v: 0, depth: 18, length: 60, alongU: true },
];
const SOFA_LIFT = 9;
const BEANBAG_LIFT = 5;

/** The middle of each cushion, along the couch from its far end. */
const cushions = (couch: Couch, count: number) =>
  Array.from(
    { length: count },
    (_, cushion) => 7 + (Math.floor((couch.length - 12) / count) * (2 * cushion + 1)) / 2,
  );

const sofaPlaces = (couch: Couch, count: number): Place[] =>
  cushions(couch, count).map((along) => {
    const [u, v] = onCouchAt(couch, 12, along);
    return { u, v, direction: couch.alongU ? "down-left" : "down-right", lift: SOFA_LIFT };
  });

const [LEFT_SOFA, RIGHT_SOFA] = LOUNGE_COUCHES;
const [leftEnd, leftMiddle, leftOtherEnd] = sofaPlaces(LEFT_SOFA, 3);
const [rightFar, rightNear] = sofaPlaces(RIGHT_SOFA, 2);
const BEANBAGS: readonly Place[] = [
  { u: 50, v: 78, direction: "down-right", lift: BEANBAG_LIFT },
  { u: 80, v: 52, direction: "down-left", lift: BEANBAG_LIFT },
  { u: 76, v: 80, direction: "down-left", lift: BEANBAG_LIFT },
];
const [nearDoor, nearTea, nearRug] = BEANBAGS;

const definedPlaces = (places: ReadonlyArray<Place | undefined>): Place[] =>
  places.filter((place): place is Place => place !== undefined);

/** Taken in this order so the first people to rest do not sit elbow to elbow. */
const LOUNGE_SEATS = definedPlaces([
  leftEnd,
  rightNear,
  nearDoor,
  leftOtherEnd,
  nearTea,
  rightFar,
  nearRug,
  leftMiddle,
]);

export const LOUNGE_LAYOUT: RoomLayout = {
  furniture: [
    { u0: 0, u1: 11, v0: 2, v1: 16, height: 54 },
    around(15, 9, 3, 50),
    { u0: 42, u1: 62, v0: 45, v1: 63, height: 15 },
    { u0: 103, u1: 126, v0: 0, v1: 14, height: 30 },
    { u0: 89, u1: 101, v0: 0, v1: 16, height: 46 },
    ...LOUNGE_COUCHES.map((couch) => couchFootprint(couch, COUCH_HEIGHT)),
    ...BEANBAGS.map(({ u, v }) => around(u, v, 8, 12)),
  ],
  seats: LOUNGE_SEATS,
  spots: LOUNGE_SEATS,
  desks: [],
  couches: LOUNGE_COUCHES,
  door: DOOR,
};

const HOME_DESK: Place = { u: 68, v: 28, direction: "up-right", lift: 11 };

/** What stands on the floor of the user's studio, where art/home/studio.ts draws it. */
export const STUDIO_FURNITURE = {
  monstera: around(12, 12, 6, 40),
  sill: { u0: 0, u1: 6, v0: 19, v1: 61, height: 29 },
  desk: { u0: 38, u1: 108, v0: 2, v1: 22, height: 41 },
  nightstand: { u0: 2, u1: 13, v0: 57, v1: 67, height: 30 },
  headboard: { u0: 0, u1: 4, v0: 70, v1: 106, height: 26 },
  bed: { u0: 4, u1: 53, v0: 69, v1: 107, height: 14 },
  beanBag: { u0: 92, u1: 112, v0: 86, v1: 102, height: 20 },
} as const satisfies Readonly<Record<string, Footprint>>;

/** The user's studio: a desk with two screens, a bed, a bean bag. No door: the user is home. */
export const HOME_LAYOUT: RoomLayout = {
  furniture: Object.values(STUDIO_FURNITURE),
  seats: [],
  spots: [
    HOME_DESK,
    { u: 48, v: 76, direction: "down-right", lift: 14 },
    { u: 100, v: 94, direction: "down-left", lift: 8 },
  ],
  desks: [],
  couches: [],
  door: null,
};
