// Derived from OpenSpace src/room/pet-hd.ts and src/room/cozy/pet.ts (MIT, see ../../NOTICE): the
// pet in "HD", one room pixel an art pixel, in each activity (walking on two frames), happy when
// cuddled. A droid does not sleep: at rest its eye stays lit. The drawing is a pure PixelGrid;
// petSprite turns it into a canvas once, mirrored to face left.
import { HEART_MS, type PetActivity } from "../../model/pet.ts";
import { boundedCache } from "../people-hd/cache.ts";
import { gridCanvas, PixelGrid } from "../pixels.ts";
import {
  paintAlien,
  paintAxolotl,
  paintClawd,
  paintCrab,
  paintDuck,
  paintFirefly,
  paintGolem,
  paintOctopus,
  paintOwl,
  paintParrot,
  paintPenguin,
  paintRocky,
  paintSlime,
  paintTurtle,
} from "./critters.ts";
import { paintDroid } from "./droid.ts";
import { furTones, type Look, type Pose } from "./kit.ts";
import {
  paintCapybara,
  paintCat,
  paintDog,
  paintDragon,
  paintFox,
  paintGhostCat,
  paintHedgehog,
  paintManeki,
  paintRabbit,
  paintRedPanda,
  paintRobotDog,
} from "./mammals.ts";
import { PET_PALETTE as C } from "./palette.ts";
import { furOf, type PetChoice, type PlainPetKind } from "./species.ts";

/** The size of every pet's grid, in art pixels. */
const PET_SIZE = { width: 40, height: 30 } as const;
/** Where its paws (a droid's wheels) stand in its grid facing right: the outline under them. */
export const PET_FEET = { x: 20, y: 29 } as const;
/** Where its paws stand in its grid facing right, or mirrored to face left. */
const petFeet = (left: boolean) => ({
  x: left ? PET_SIZE.width - 1 - PET_FEET.x : PET_FEET.x,
  y: PET_FEET.y,
});
/** The part of the grid a picker's thumbnail shows: every pet sitting or walking fits in it. */
export const PET_THUMB = { x: 2, y: 3, width: 36, height: 27 } as const;

const PAINTERS: Readonly<Record<PlainPetKind, (grid: PixelGrid, look: Look, pose: Pose) => void>> =
  {
    duck: paintDuck,
    capybara: paintCapybara,
    axolotl: paintAxolotl,
    rocky: paintRocky,
    clawd: paintClawd,
    fox: paintFox,
    redPanda: paintRedPanda,
    rabbit: paintRabbit,
    hedgehog: paintHedgehog,
    owl: paintOwl,
    parrot: paintParrot,
    penguin: paintPenguin,
    turtle: paintTurtle,
    crab: paintCrab,
    octopus: paintOctopus,
    firefly: paintFirefly,
    ghostCat: paintGhostCat,
    manekiNeko: paintManeki,
    robotDog: paintRobotDog,
    alien: paintAlien,
    dragon: paintDragon,
    slime: paintSlime,
    golem: paintGolem,
  };

/** The pet facing right in an activity (`frame`: a step, a tail's flick), its paws at PET_FEET. */
export function petGrid(
  choice: PetChoice,
  activity: PetActivity,
  frame: 0 | 1,
  cuddled = false,
): PixelGrid {
  // drawn around its paws, (0, 0) the cell they stand on, up negative
  const grid = new PixelGrid(-PET_FEET.x, -PET_FEET.y, PET_SIZE.width, PET_SIZE.height);
  const pose: Pose = { activity, frame, cuddled };
  if (choice.kind === "droid") paintDroid(grid, choice.variant, furOf(choice), pose);
  else {
    const look: Look = {
      fur: furTones(furOf(choice)),
      iris: choice.kind === "cat" ? (choice.colors?.eyes ?? C.cats.eyes) : C.black,
    };
    if (choice.kind === "cat") paintCat(grid, choice.variant, look, pose);
    else if (choice.kind === "dog") paintDog(grid, choice.variant, look, pose);
    else PAINTERS[choice.kind](grid, look, pose);
  }
  const cells = new PixelGrid(0, 0, PET_SIZE.width, PET_SIZE.height);
  cells.cells = grid.cells;
  return cells;
}

/** How far above its paws the top of a grid is, in art pixels. */
export function petHeight(grid: PixelGrid): number {
  const first = grid.cells.findIndex((cell) => cell !== null);
  return first < 0 ? 0 : PET_FEET.y - Math.floor(first / grid.width);
}

const sprites = boundedCache<string, HTMLCanvasElement>(96);

/** The pet's picture, drawn once and kept; `left`: facing left, its paws at petFeet(true). */
export function petSprite(
  choice: PetChoice,
  activity: PetActivity,
  frame: 0 | 1,
  left: boolean,
  cuddled: boolean,
): HTMLCanvasElement {
  const key = `${JSON.stringify(choice)}|${activity}|${frame}|${left}|${cuddled}`;
  let canvas = sprites.get(key);
  if (!canvas) {
    canvas = gridCanvas(petGrid(choice, activity, frame, cuddled), left);
    sprites.set(key, canvas);
  }
  return canvas;
}

const tops = boundedCache<string, number>(16);

/** How far above its paws the top of the pet is, sitting up: where its hearts rise from. */
export function petTop(choice: PetChoice): number {
  const key = JSON.stringify(choice);
  let top = tops.get(key);
  if (top === undefined) {
    top = petHeight(petGrid(choice, "sit", 0));
    tops.set(key, top);
  }
  return top;
}

const HEART = [
  [1, 0],
  [3, 0],
  [0, 1],
  [1, 1],
  [2, 1],
  [3, 1],
  [4, 1],
  [1, 2],
  [2, 2],
  [3, 2],
  [2, 3],
] as const;

/** The hearts of a cuddle, rising from the pet's head (`head`: its top, `x`: its middle) and fading. */
export function paintHearts(
  context: CanvasRenderingContext2D,
  hearts: readonly number[],
  time: number,
  x: number,
  head: number,
) {
  context.fillStyle = C.heart;
  hearts.forEach((born, index) => {
    const age = (time - born) / HEART_MS;
    if (age < 0 || age >= 1) return;
    context.globalAlpha = 1 - age * age;
    const left = Math.round(x - 5 + Math.sin(age * 7 + index * 2) * 6 + (index % 2 ? 4 : -4));
    const top = Math.round(head + 6 - age * 34);
    for (const [px, py] of HEART) context.fillRect(left + px * 2, top + py * 2, 2, 2);
  });
  context.globalAlpha = 1;
}

/** The pet in a pose, its paws at `feet` in the room's pixels. */
export function paintPet(
  context: CanvasRenderingContext2D,
  choice: PetChoice,
  pose: Pose & { readonly left: boolean },
  feet: { readonly x: number; readonly y: number },
) {
  const sprite = petSprite(choice, pose.activity, pose.frame, pose.left, pose.cuddled);
  const at = petFeet(pose.left);
  context.drawImage(sprite, Math.round(feet.x - at.x), Math.round(feet.y - at.y));
}
