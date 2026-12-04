import { DEFAULT_LOOK } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { canRedo, currentLook, pushLook, redoLook, startHistory, undoLook } from "./lookHistory";

const AFRO = { ...DEFAULT_LOOK, hair: "afro" as const };
const BUN = { ...DEFAULT_LOOK, hair: "bun" as const };

describe("look history", () => {
  it("undoes back to the first look and redoes forward again", () => {
    const history = pushLook(pushLook(startHistory(DEFAULT_LOOK), AFRO), BUN);

    const undone = undoLook(undoLook(undoLook(history)));
    expect(currentLook(undone)).toBe(DEFAULT_LOOK);
    expect(currentLook(redoLook(redoLook(redoLook(undone))))).toBe(BUN);
  });

  it("drops the undone looks once a new one is made", () => {
    const history = pushLook(undoLook(pushLook(startHistory(DEFAULT_LOOK), AFRO)), BUN);

    expect(canRedo(history)).toBe(false);
    expect(currentLook(undoLook(history))).toBe(DEFAULT_LOOK);
  });
});
