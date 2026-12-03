import {
  BEARD_STYLES,
  BOTTOMS,
  DEFAULT_LOOK,
  EYE_STYLES,
  GEAR,
  GEAR_SLOTS,
  HAIR_STYLES,
  HATS,
  SHOES,
  TOPS,
  type Look,
} from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { ANCHOR, hdArt, hdHeight, type Pose } from "./sprite.ts";

const FRONT: Pose = {
  direction: "down-right",
  posture: "stand",
  step: 0,
  gesture: "none",
  smiling: false,
  asleep: false,
  droop: 0,
  onDesk: false,
  blinking: false,
  breathing: false,
};
const BACK: Pose = { ...FRONT, direction: "up-right" };
const look = (part: Partial<Look>): Look => ({ ...DEFAULT_LOOK, ...part });
/** What a look shows from the front and from the back: two looks with the same picture look the same. */
const picture = (worn: Look) =>
  [FRONT, BACK].map((pose) => hdArt(worn, pose).cells.join()).join("|");

function lowestRow(worn: Look, pose: Pose): number {
  const art = hdArt(worn, pose);
  const last = art.cells.findLastIndex((cell) => cell !== null);
  return art.y0 + Math.floor(last / art.width);
}

describe("the HD people", () => {
  // A trait with no HD drawing, or drawn like another, cannot be told apart in the scene.
  it("draws every value of every trait of the look, each its own way", () => {
    const traits: [string, readonly Partial<Look>[]][] = [
      ["hair", HAIR_STYLES.map((hair) => ({ hair }))],
      ["beard", BEARD_STYLES.map((beard) => ({ beard }))],
      ["eyes", EYE_STYLES.map((eyes) => ({ eyes }))],
      ["hat", HATS.map((hat) => ({ hat }))],
      ["top", TOPS.map((top) => ({ top }))],
      ["bottom", BOTTOMS.map((bottom) => ({ bottom }))],
      ["shoes", SHOES.map((shoes) => ({ shoes }))],
      ...GEAR_SLOTS.map((slot): [string, Partial<Look>[]] => [
        slot,
        GEAR[slot].map((gear) => ({ [slot]: gear })),
      ]),
      [
        "extras",
        [{}, { glasses: "#121419" }, { sunglasses: true }, { headphones: true }, { watch: true }],
      ],
    ];
    for (const [trait, values] of traits) {
      const seen = new Map<string, string>();
      for (const value of values) {
        const drawn = picture(look(value));
        const name = JSON.stringify(value);
        expect(drawn.replaceAll(",", ""), `${trait}: ${name} draws nothing`).not.toBe("|");
        expect(seen.get(drawn), `${trait}: ${name} is drawn like ${seen.get(drawn)}`).toBe(
          undefined,
        );
        seen.set(drawn, name);
      }
    }
  });

  // Feet above or below the anchor float over the floor or sink into it.
  it("stands on its anchor whatever its shoes and bottom, from the front and the back", () => {
    const looks = [
      ...SHOES.map((shoes) => look({ shoes })),
      ...BOTTOMS.map((bottom) => look({ bottom })),
    ];
    const poses: Pose[] = [FRONT, BACK, { ...FRONT, posture: "walk", step: 1 }];
    for (const worn of looks) {
      for (const pose of poses) {
        expect(lowestRow(worn, pose), `${worn.shoes} ${worn.bottom} ${pose.direction}`).toBe(
          ANCHOR.stand,
        );
      }
    }
  });

  // The state markers sit on top of the height: a hat left out would be covered.
  it("is as tall as its hat, and shorter seated", () => {
    expect(hdHeight(look({ hat: "tophat" }), FRONT)).toBeGreaterThan(hdHeight(DEFAULT_LOOK, FRONT));
    expect(hdHeight(DEFAULT_LOOK, { ...FRONT, posture: "sit" })).toBeLessThan(
      hdHeight(DEFAULT_LOOK, FRONT),
    );
  });

  it("drops its head as it nods off, and lower on the desk, from either side", () => {
    for (const seated of [
      { ...FRONT, posture: "sit" },
      { ...BACK, posture: "sit" },
    ] as const) {
      const upright = hdHeight(DEFAULT_LOOK, seated);
      const nodding = hdHeight(DEFAULT_LOOK, { ...seated, asleep: true, droop: 2 });
      const onDesk = hdHeight(DEFAULT_LOOK, { ...seated, asleep: true, onDesk: true });
      expect(nodding).toBeLessThan(upright);
      expect(onDesk).toBeLessThan(nodding);
    }
  });
});
