import { DEFAULT_LOOK } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { glassesChoiceOf, wearGlasses } from "./lookChoices";

describe("wearGlasses", () => {
  it("puts glasses back on in the frame colour they had", () => {
    const red = { ...DEFAULT_LOOK, glasses: "#c43c5a" };
    const shaded = { ...red, ...wearGlasses(red, "sun") };
    const back = { ...shaded, ...wearGlasses(red, "on") };

    expect(glassesChoiceOf(shaded)).toBe("sun");
    expect(back.glasses).toBe("#c43c5a");
    expect(glassesChoiceOf(back)).toBe("on");
  });

  it("takes every pair off", () => {
    const shaded = { ...DEFAULT_LOOK, ...wearGlasses(DEFAULT_LOOK, "sun") };

    expect(glassesChoiceOf({ ...shaded, ...wearGlasses(shaded, "none") })).toBe("none");
  });
});
