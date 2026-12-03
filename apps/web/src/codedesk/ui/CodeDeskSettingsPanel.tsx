import { useGT } from "gt-react";

import { SettingsPageContainer, SettingsSection } from "../../components/settings/settingsLayout";
import { CodeDeskInterfaceSettingsRow } from "./CodeDeskInterfaceSettingsRow";
import { TeamSection } from "./team/TeamSection";

export function CodeDeskSettingsPanel() {
  const gt = useGT();
  return (
    <SettingsPageContainer>
      <SettingsSection id="codedesk-interface-section" title={gt`Interface`}>
        <CodeDeskInterfaceSettingsRow />
      </SettingsSection>
      <TeamSection />
    </SettingsPageContainer>
  );
}
