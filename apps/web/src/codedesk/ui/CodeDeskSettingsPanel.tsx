import { useGT } from "gt-react";

import { SettingsPageContainer, SettingsSection } from "../../components/settings/settingsLayout";
import { CodeDeskAmbianceSettingsRow } from "./CodeDeskAmbianceSettingsRow";
import { CodeDeskFestivalSettingsRows } from "./CodeDeskFestivalSettingsRows";
import { CodeDeskInterfaceSettingsRow } from "./CodeDeskInterfaceSettingsRow";
import {
  CodeDeskSidebarDisplaySettingsRow,
  CodeDeskThreadDisplaySettingsRow,
} from "./CodeDeskDisplaySettingsRows";
import { CodeDeskLifeSettingsRows, CodeDeskNamesSettingsRow } from "./CodeDeskLifeSettingsRows";
import { CodeDeskHomeSection } from "./home/CodeDeskHomeSection";
import { TeamSection } from "./team/TeamSection";

export function CodeDeskSettingsPanel() {
  const gt = useGT();
  return (
    <SettingsPageContainer>
      <SettingsSection id="codedesk-interface-section" title={gt`Interface`}>
        <CodeDeskInterfaceSettingsRow />
        <CodeDeskThreadDisplaySettingsRow />
        <CodeDeskSidebarDisplaySettingsRow />
      </SettingsSection>
      <SettingsSection id="codedesk-rooms-section" title={gt`Rooms`}>
        <CodeDeskAmbianceSettingsRow />
        <CodeDeskNamesSettingsRow />
      </SettingsSection>
      <SettingsSection id="codedesk-events-section" title={gt`Events`}>
        <CodeDeskFestivalSettingsRows />
        <CodeDeskLifeSettingsRows />
      </SettingsSection>
      <CodeDeskHomeSection />
      <TeamSection />
    </SettingsPageContainer>
  );
}
