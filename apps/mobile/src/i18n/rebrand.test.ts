import {
  createProductRename,
  registerProductRename,
  UPSTREAM_PRODUCT_NAME,
} from "@t3tools/shared/rebrand";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

import { getMessages, initializeGT, msg } from "gt-react-native/testing";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import fr from "./translations/fr.json";
import { PRODUCT_NAME } from "../lib/mobileBranding";

const translations = NodePath.join(import.meta.dirname, "translations");
const catalogs = NodeFS.readdirSync(translations)
  .filter((file) => file.endsWith(".json"))
  .map((file) => [
    file,
    JSON.parse(NodeFS.readFileSync(NodePath.join(translations, file), "utf8")) as unknown,
  ]);

describe("createProductRename", () => {
  it.each(catalogs)("leaves no upstream product name in %s", (_file, catalog) => {
    expect(JSON.stringify(createProductRename(PRODUCT_NAME)(catalog))).not.toMatch(/T3[ -]Code/);
  });
});

// gt-react-native renders through its own copy of the patched gt packages.
describe.each(["en", "fr"])("rendered %s messages", (locale) => {
  beforeAll(() => {
    registerProductRename(PRODUCT_NAME);
    initializeGT({ defaultLocale: "en", locale, translations: { fr } });
  });
  afterAll(() => {
    registerProductRename(UPSTREAM_PRODUCT_NAME);
    initializeGT({ defaultLocale: "en" });
  });

  it("name the fork in the UI's own copy", async () => {
    const text = (await getMessages())(msg("Welcome to T3 Code"));
    expect(text).toContain(PRODUCT_NAME);
    expect(text).not.toContain(UPSTREAM_PRODUCT_NAME);
  });
});
