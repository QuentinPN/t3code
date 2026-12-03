import { useGT } from "gt-react";

import { SettingsPageContainer, SettingsSection } from "../../components/settings/settingsLayout";
import { CodeDeskAmbianceSettingsRow } from "./CodeDeskAmbianceSettingsRow";
import { CodeDeskInterfaceSettingsRow } from "./CodeDeskInterfaceSettingsRow";
import { CodeDeskHomeSection } from "./home/CodeDeskHomeSection";
import { TeamSection } from "./team/TeamSection";

export function CodeDeskSettingsPanel() {
  const gt = useGT();
  return (
    <SettingsPageContainer>
      <SettingsSection id="codedesk-interface-section" title={gt`Interface`}>
        <CodeDeskInterfaceSettingsRow />
      </SettingsSection>
      <SettingsSection id="codedesk-rooms-section" title={gt`Rooms`}>
        <CodeDeskAmbianceSettingsRow />
      </SettingsSection>
      <CodeDeskHomeSection />
      <TeamSection />
    </SettingsPageContainer>
  );
}
