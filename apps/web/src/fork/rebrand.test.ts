import { getMessages, initializeGT, msg } from "gt-react/testing";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import fr from "../i18n/translations/fr.json";
import {
  createProductRename,
  registerProductRename,
  UPSTREAM_PRODUCT_NAME,
} from "@t3tools/shared/rebrand";

const catalogs = Object.entries(
  import.meta.glob<unknown>("../i18n/translations/*.json", { eager: true, import: "default" }),
);

// ForkAttributionRow's message.
const attribution = msg`${{ fork: "Cod3Desk" }} is an unofficial fork based on the ${{ upstream: UPSTREAM_PRODUCT_NAME }} source code. It is not affiliated with or endorsed by ${{ company: "T3 Tools" }}.`;

describe("createProductRename", () => {
  it.each(catalogs)("leaves no upstream product name in %s", (_file, catalog) => {
    expect(JSON.stringify(createProductRename("Cod3Desk")(catalog))).not.toMatch(/T3[ -]Code/);
  });
});

describe.each(["en", "fr"])("rendered %s messages", (locale) => {
  beforeAll(() => {
    registerProductRename("Cod3Desk");
    initializeGT({ defaultLocale: "en", locale, translations: { fr } });
  });
  afterAll(() => {
    registerProductRename(UPSTREAM_PRODUCT_NAME);
    initializeGT({ defaultLocale: "en" });
  });

  it("name the fork in the UI's own copy", async () => {
    const text = (await getMessages())(msg("Welcome to T3 Code"));
    expect(text).toContain("Cod3Desk");
    expect(text).not.toContain(UPSTREAM_PRODUCT_NAME);
  });

  it("keep the names the fork attribution passes as values", async () => {
    const text = (await getMessages())(attribution);
    expect(text).toContain(UPSTREAM_PRODUCT_NAME);
    expect(text).toContain("T3 Tools");
  });
});
