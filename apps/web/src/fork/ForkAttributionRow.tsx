import { useGT } from "gt-react";

import { APP_BASE_NAME } from "../branding";
import { SettingsRow } from "../components/settings/settingsLayout";
import { UPSTREAM_PRODUCT_NAME } from "@t3tools/shared/rebrand";

/** The attribution TRADEMARK.md asks of forks. The names are values so the catalog rebrand keeps them. */
export function ForkAttributionRow() {
  const gt = useGT();
  return (
    <SettingsRow
      title={gt`Unofficial fork`}
      description={gt`${{ fork: APP_BASE_NAME }} is an unofficial fork based on the ${{ upstream: UPSTREAM_PRODUCT_NAME }} source code. It is not affiliated with or endorsed by ${{ company: "T3 Tools" }}.`}
    />
  );
}
