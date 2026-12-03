// Derived from OpenSpace src/room/pet.ts (MIT, see ../NOTICE): the user's pet as the scene
// animates it at home. It walks its errands (model/pet.ts), climbing onto its bed and down again,
// rests at their end, and stops to enjoy a cuddle; with reduced motion it rests where it is.
import type { PetChoice } from "../art/pets-hd/species.ts";
import { hashOf } from "../model/hash.ts";
import type { Point } from "../model/geometry.ts";
import type { RoomLayout } from "../model/layouts.ts";
import {
  CUDDLE_MS,
  HEART_MS,
  PET_SPEED,
  cuddleHearts,
  petErrand,
  petGrounds,
  restMs,
  type PetActivity,
  type PetBed,
  type PetGrounds,
  type PetRest,
} from "../model/pet.ts";
import { floorOf, walkAlong, type Walker } from "./actors.ts";

/** A home as its pet lives in it: where things stand, and its bed if it has one. */
export interface PetHome {
  readonly layout: RoomLayout;
  readonly petBed?: PetBed;
}

export interface PetActor extends Walker {
  /** The home it lives in: another home, another pet, asleep on its bed. */
  readonly home: PetHome;
  activity: PetActivity;
  /** What it does once its walk is over. */
  planned: PetRest;
  /** When its rest is over, on the frames' clock. */
  until: number;
  /** Errands it went on: the next one's roll. */
  errands: number;
  /** When each heart of a cuddle rises. */
  hearts: number[];
}

/** The pet as the scene shows it: where it is and what it is. */
export interface ScenePet {
  readonly actor: PetActor;
  readonly choice: PetChoice;
}

const SEED = hashOf("pet");
const grounds = new WeakMap<PetHome, PetGrounds>();

function groundsOf(home: PetHome): PetGrounds {
  let found = grounds.get(home);
  if (!found) {
    found = petGrounds(home.layout, home.petBed);
    grounds.set(home, found);
  }
  return found;
}

const same = (a: Point, b: Point) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;

/** The pet living in `home`: `kept` while it lives there, else one asleep on its bed. */
export function petIn(kept: PetActor | null, home: PetHome, time: number): PetActor {
  if (kept?.home === home) return kept;
  const { bed } = groundsOf(home);
  return {
    home,
    path: [],
    x: bed.x,
    y: bed.y,
    direction: "down-right",
    walked: 0,
    activity: "sleep",
    planned: "sleep",
    until: time + restMs(SEED, 0, "sleep"),
    errands: 0,
    hearts: [],
  };
}

/** The way to `to`: down off its bed first when it is on it, up onto it last when it goes there. */
function wayTo(pet: PetActor, to: Point): Point[] {
  const { bed, bedside } = groundsOf(pet.home);
  const route = floorOf(pet.home.layout).route;
  const raised = !same(bed, bedside);
  const onBed = raised && same(pet, bed);
  const from = onBed ? bedside : { x: pet.x, y: pet.y };
  const down = onBed ? [bedside] : [];
  if (to !== bed || !raised) return [...down, ...route(from, to)];
  return [...down, ...route(from, bedside), bed];
}

/** Walks the pet `dtMs` further along its errand, or rests, or sets off on the next one. */
export function stepPet(pet: PetActor, dtMs: number, time: number, reducedMotion: boolean) {
  if (pet.hearts.length > 0) pet.hearts = pet.hearts.filter((born) => time - born < HEART_MS);
  if (reducedMotion) {
    pet.path = [];
    pet.activity = "sleep";
    return;
  }
  if (pet.activity === "walk") {
    walkAlong(pet, (PET_SPEED * dtMs) / 1000);
    if (pet.path.length > 0) return;
    pet.activity = pet.planned;
    pet.until = time + restMs(SEED, pet.errands, pet.planned);
  } else if (time >= pet.until) {
    pet.errands += 1;
    const errand = petErrand(SEED, pet.errands, groundsOf(pet.home));
    pet.path = wayTo(pet, errand.to);
    pet.planned = errand.doing;
    pet.activity = "walk";
  }
}

/** How many pixels up its paws are: on its bed while it rests there. */
export function petLift(pet: PetActor): number {
  const { bed, bedZ } = groundsOf(pet.home);
  return pet.path.length === 0 && same(pet, bed) ? bedZ : 0;
}

/** A cuddle: it stops, wakes and sits a while, and hearts rise. */
export function cuddlePet(pet: PetActor, time: number) {
  if (pet.activity === "walk" || pet.activity === "sleep") pet.activity = "sit";
  pet.path = [];
  pet.until = Math.max(pet.until, time + CUDDLE_MS);
  pet.hearts.push(...cuddleHearts(time));
}
