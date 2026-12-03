import { describe, expect, it } from "vite-plus/test";

import { HOME_WIDGET_IDS, moveHomeWidget, resolveHomeWidgetsSettings } from "./config";

describe("resolveHomeWidgetsSettings", () => {
  it("keeps the saved order, drops unknown ids and appends widgets added since", () => {
    const settings = resolveHomeWidgetsSettings({
      order: ["cost", "gone", "now", "cost"],
      off: ["gone", "recent"],
    });
    expect(settings.order).toEqual(["cost", "now", "needs", "active", "recent", "activity"]);
    expect(settings.off).toEqual(["recent"]);
  });

  it("starts with every widget shown, expanded, over 24 hours", () => {
    expect(resolveHomeWidgetsSettings({})).toEqual({
      order: HOME_WIDGET_IDS,
      off: [],
      collapsed: false,
      range: "24h",
    });
  });
});

describe("moveHomeWidget", () => {
  it("moves one place and stops at either end", () => {
    expect(moveHomeWidget(HOME_WIDGET_IDS, "needs", -1).slice(0, 2)).toEqual(["needs", "now"]);
    expect(moveHomeWidget(HOME_WIDGET_IDS, "now", -1)).toEqual(HOME_WIDGET_IDS);
    expect(moveHomeWidget(HOME_WIDGET_IDS, "cost", 1)).toEqual(HOME_WIDGET_IDS);
  });
});
