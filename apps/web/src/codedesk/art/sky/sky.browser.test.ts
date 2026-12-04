import { expect, it } from "vite-plus/test";

import { AMBIANCE_IDS } from "../ambiances/index.ts";
import { paintSkyBackdrop } from "./index.ts";

const at = (hour: number) => new Date(2026, 11, 4, hour).getTime();

it.each(AMBIANCE_IDS.flatMap((ambiance) => [2, 7, 12, 19].map((hour) => ({ ambiance, hour }))))(
  "covers the whole canvas behind the $ambiance rooms at $hour h, Christmas snow and all",
  ({ ambiance, hour }) => {
    const canvas = document.createElement("canvas");
    canvas.width = 301;
    canvas.height = 187;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No 2D context");
    paintSkyBackdrop(context, { ambiance, shownAt: at(hour), festival: "christmas" }, 1, 12.5);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const clear = data.filter((value, index) => index % 4 === 3 && value < 255).length;
    expect(clear).toBe(0);
  },
);
