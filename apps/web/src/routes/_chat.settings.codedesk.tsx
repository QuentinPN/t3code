import { createFileRoute } from "@tanstack/react-router";

import { CodeDeskSettingsPanel } from "../codedesk/ui/CodeDeskSettingsPanel";
import { teamEditorSearch } from "../codedesk/ui/team/teamEditor";

export const Route = createFileRoute("/_chat/settings/codedesk")({
  validateSearch: teamEditorSearch,
  component: CodeDeskSettingsPanel,
});
