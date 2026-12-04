import { T, useGT } from "gt-react";
import { describe, expect, it } from "vite-plus/test";

import { render } from "../../test/render";
import { UPSTREAM_PRODUCT_NAME } from "@t3tools/shared/rebrand";

// The first two are messages the app ships, so French renders their catalog translations.
function Copy() {
  const gt = useGT();
  return (
    <>
      <span data-testid="string">{gt`T3 Code home`}</span>
      <p data-testid="jsx">
        <T>Keep T3 Code open while the relay client is installed.</T>
      </p>
      <p data-testid="nested-jsx">
        <T>
          Start <strong>T3 Code</strong> there first.
        </T>
      </p>
    </>
  );
}

describe.each(["en", "fr"])("product name in %s", (locale) => {
  it("shows the fork's name in strings and <T> content", async () => {
    await using screen = await render(<Copy />, { router: false, locale });
    for (const id of ["string", "jsx", "nested-jsx"]) {
      const text = screen.getByTestId(id).element().textContent;
      expect(text).toContain("Cod3Desk");
      expect(text).not.toContain(UPSTREAM_PRODUCT_NAME);
    }
  });
});
