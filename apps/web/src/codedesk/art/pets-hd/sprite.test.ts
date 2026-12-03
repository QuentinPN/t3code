// Derived from OpenSpace src/room/pet-hd.test.ts (MIT, see ../../NOTICE).
import { describe, expect, it } from "vite-plus/test";

import type { PetActivity } from "../../model/pet.ts";
import type { PixelGrid } from "../pixels.ts";
import { DROID_MODELS, PET_CHOICES, petChoiceOf, type PetChoice } from "./species.ts";
import { PET_FEET, PET_THUMB, petGrid, petHeight } from "./sprite.ts";

const POSES = (["sleep", "sit", "wash", "walk"] as const).flatMap(
  (activity) => [[activity, 0] as const, [activity, 1] as const] satisfies [PetActivity, 0 | 1][],
);
/** The pets that float above the floor while awake. */
const FLOATING = new Set<string>(["ghostCat", "firefly"]);
/** The tallest a pet sitting up or walking may be: three quarters of an HD person, ears and all. */
const TALLEST = 27;

const nameOf = (pet: PetChoice) => ("variant" in pet ? `${pet.kind} ${pet.variant}` : pet.kind);

function bounds(grid: PixelGrid) {
  let [top, bottom, left, right] = [Infinity, -1, Infinity, -1];
  grid.cells.forEach((cell, index) => {
    if (!cell) return;
    const x = index % grid.width;
    const y = Math.floor(index / grid.width);
    [top, bottom] = [Math.min(top, y), Math.max(bottom, y)];
    [left, right] = [Math.min(left, x), Math.max(right, x)];
  });
  return { top, bottom, left, right, width: right - left + 1 };
}

describe("the HD pets", () => {
  it("draws every pet in every activity whole, on its paws, a floating one above them", () => {
    for (const pet of PET_CHOICES) {
      for (const [activity, frame] of POSES) {
        for (const cuddled of [false, true]) {
          const { top, bottom, left, right } = bounds(petGrid(pet, activity, frame, cuddled));
          const name = `${nameOf(pet)} ${activity} ${frame}${cuddled ? " cuddled" : ""}`;
          expect(bottom, `${name}: drawn`).toBeGreaterThanOrEqual(0);
          expect(top > 0 && left > 0 && right < 39, `${name}: not cut off`).toBe(true);
          expect(left <= PET_FEET.x && PET_FEET.x <= right, `${name}: over its paws`).toBe(true);
          if (FLOATING.has(pet.kind) && activity !== "sleep") {
            expect(bottom, `${name}: floats`).toBeLessThan(PET_FEET.y);
          } else {
            expect(bottom, `${name}: on the floor`).toBe(PET_FEET.y);
          }
        }
      }
    }
  });

  it("fits every pet, walking or sitting, whole in the picker's thumbnail", () => {
    const { x, y, width, height } = PET_THUMB;
    for (const pet of PET_CHOICES) {
      for (const [activity, frame] of POSES.filter(([pose]) => pose === "walk" || pose === "sit")) {
        const { top, bottom, left, right } = bounds(petGrid(pet, activity, frame));
        expect(
          left >= x && right < x + width && top >= y && bottom < y + height,
          `${nameOf(pet)} ${activity} ${frame}`,
        ).toBe(true);
      }
    }
  });

  it("keeps a pet smaller than a person, and lower and longer asleep than sitting up", () => {
    for (const pet of PET_CHOICES) {
      for (const [activity, frame] of POSES) {
        const height = petHeight(petGrid(pet, activity, frame));
        expect(height >= 7 && height <= TALLEST, `${nameOf(pet)} ${activity} ${frame}`).toBe(true);
      }
      if (pet.kind === "droid") continue;
      const asleep = petGrid(pet, "sleep", 0);
      expect(petHeight(asleep), `${nameOf(pet)}: lower asleep`).toBeLessThan(
        petHeight(petGrid(pet, "sit", 0)),
      );
      expect(bounds(asleep).width, `${nameOf(pet)}: longer asleep`).toBeGreaterThan(
        petHeight(asleep),
      );
    }
  });

  it("draws each pet in the colour chosen, and a cat with the eyes chosen", () => {
    const fur = "#123456";
    for (const pet of PET_CHOICES) {
      for (const activity of ["sleep", "sit", "walk"] as const) {
        const cells = petGrid({ ...pet, colors: { fur } }, activity, 0).cells;
        expect(cells.includes(fur), `${nameOf(pet)} ${activity}`).toBe(true);
      }
    }
    const eyes = "#4d8dff";
    const cat = { kind: "cat", variant: "tabby" } as const;
    expect(petGrid({ ...cat, colors: { eyes } }, "sit", 0).cells).toContain(eyes);
    expect(petGrid(cat, "sit", 0).cells).not.toContain(eyes);
  });

  it("shows how happy a pet is when cuddled", () => {
    for (const pet of PET_CHOICES) {
      for (const activity of ["sit", "walk"] as const) {
        expect(petGrid(pet, activity, 0, true).cells, `${nameOf(pet)} ${activity}`).not.toEqual(
          petGrid(pet, activity, 0).cells,
        );
      }
    }
  });

  it("never puts a droid to sleep: at rest, its eye lit, it stands as when it sits", () => {
    for (const variant of DROID_MODELS) {
      const droid = { kind: "droid", variant } as const;
      expect(petGrid(droid, "sleep", 0).cells).toEqual(petGrid(droid, "sit", 0).cells);
    }
  });

  // A later version's pet must still draw something rather than break the scene.
  it("draws a species or variant this version does not know as a known pet", () => {
    expect(petChoiceOf({ species: "phoenix" })).toEqual({ kind: "cat", variant: "plain" });
    expect(petChoiceOf({ species: "dog", variant: "poodle" })).toEqual({
      kind: "dog",
      variant: "labrador",
    });
  });
});
