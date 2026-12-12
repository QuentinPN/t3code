import { DEFAULT_LOOK } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";

import { hdArt } from "../../art/people-hd/sprite";
import { pieceTile } from "./lookTiles";

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- fork test written before this rule; it stubs one module boundary.
vi.mock("../../art/people-hd/sprite", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../art/people-hd/sprite")>();
  return { ...actual, hdArt: vi.fn(actual.hdArt) };
});

it("redraws a hair tile for a new hair colour, not for a new top colour", () => {
  const look = { ...DEFAULT_LOOK, hairColor: "#c46a2a" };
  pieceTile(look, { hair: "afro" }, "head");
  const painted = vi.mocked(hdArt).mock.calls.length;

  pieceTile({ ...look, topColor: "#7a2a3a" }, { hair: "afro" }, "head");
  expect(vi.mocked(hdArt).mock.calls.length).toBe(painted);

  pieceTile({ ...look, hairColor: "#5aa0ff" }, { hair: "afro" }, "head");
  expect(vi.mocked(hdArt).mock.calls.length).toBeGreaterThan(painted);
});
