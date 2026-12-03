import { describe, expect, it } from "vite-plus/test";

import { ambianceOf, pickAmbiance } from "./ambiance.ts";

const IDS = ["office", "cafe", "space", "tokyo"];
const PROJECTS = Array.from({ length: 40 }, (_, index) => `env:project${index}`);
const choice = (
  mode: "random" | "same" | "perProject",
  perProject: Readonly<Record<string, string>> = {},
) => ({ mode, same: "tokyo", perProject });

describe("ambianceOf", () => {
  it("gives every room the same ambiance in the same mode", () => {
    expect(new Set(PROJECTS.map((key) => ambianceOf(key, choice("same"), IDS)))).toEqual(
      new Set(["tokyo"]),
    );
  });

  it("gives a project the same random ambiance every time, and rooms different ones", () => {
    const first = PROJECTS.map((key) => ambianceOf(key, choice("random"), IDS));
    const again = PROJECTS.map((key) => ambianceOf(key, choice("random"), IDS));
    expect(again).toEqual(first);
    expect(new Set(first).size).toBeGreaterThan(1);
  });

  it("gives a project its own pick, and the random one without a pick", () => {
    const picks = choice("perProject", { "env:project0": "space" });
    expect(ambianceOf("env:project0", picks, IDS)).toBe("space");
    expect(ambianceOf("env:project1", picks, IDS)).toBe(
      ambianceOf("env:project1", choice("random"), IDS),
    );
  });

  it("falls back for an ambiance this build does not draw", () => {
    expect(ambianceOf("env:a", { ...choice("same"), same: "moonBase" }, IDS)).toBe("office");
    expect(ambianceOf("env:a", choice("perProject", { "env:a": "moonBase" }), IDS)).toBe(
      ambianceOf("env:a", choice("random"), IDS),
    );
  });

  it("always gives a registered ambiance", () => {
    for (const mode of ["random", "same", "perProject"] as const) {
      for (const key of PROJECTS) expect(IDS).toContain(ambianceOf(key, choice(mode), IDS));
    }
  });
});

describe("pickAmbiance", () => {
  it.each(["random", "same", "perProject"] as const)(
    "from the %s mode, changes the picked room only",
    (mode) => {
      const before = choice(mode, mode === "perProject" ? { "env:project1": "cafe" } : {});
      const [picked, ...others] = PROJECTS.slice(0, 6);
      if (!picked) throw new Error("no project");
      const target = IDS.find((id) => id !== ambianceOf(picked, before, IDS)) ?? "office";

      const after = pickAmbiance(before, picked, target, IDS, PROJECTS.slice(0, 6));

      expect(after && ambianceOf(picked, after, IDS)).toBe(target);
      for (const other of others) {
        expect(after && ambianceOf(other, after, IDS)).toBe(ambianceOf(other, before, IDS));
      }
    },
  );

  it("changes nothing when the room already has that ambiance", () => {
    expect(pickAmbiance(choice("same"), "env:a", "tokyo", IDS, ["env:a"])).toBeNull();
  });
});
