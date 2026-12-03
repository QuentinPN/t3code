import { createFileRoute } from "@tanstack/react-router";

import { CodeDeskSettingsPanel } from "../codedesk/ui/CodeDeskSettingsPanel";

export const Route = createFileRoute("/_chat/settings/codedesk")({
  component: CodeDeskSettingsPanel,
});
