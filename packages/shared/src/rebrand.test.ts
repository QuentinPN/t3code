import { afterAll, describe, expect, it } from "vite-plus/test";

import { createProductRename, registerProductRename, UPSTREAM_PRODUCT_NAME } from "./rebrand.ts";

describe("createProductRename", () => {
  it("returns content without the upstream name as it was", () => {
    const tree = ["Open ", ["name"], " in a new window"];
    expect(createProductRename("Cod3Desk")(tree)).toBe(tree);
  });
});

describe("registerProductRename", () => {
  afterAll(() => registerProductRename(UPSTREAM_PRODUCT_NAME));

  it("registers no transform while the product keeps the upstream name", () => {
    registerProductRename("Cod3Desk");
    registerProductRename(UPSTREAM_PRODUCT_NAME);
    expect(globalThis.__GT_CONTENT_TRANSFORM__).toBeUndefined();
  });
});
