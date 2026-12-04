import { DEFAULT_CODEDESK_MODE } from "@t3tools/contracts";
import { useGT } from "gt-react";

import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { SettingResetButton, SettingsRow } from "../../components/settings/settingsLayout";
import { useSearchableSetting } from "../../components/settings/settingsSearch";
import { setCodeDeskMode, useCodeDeskMode } from "../data/profileStore";

export function CodeDeskInterfaceSettingsRow() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const mode = useCodeDeskMode();
  const classicLabel = gt`Classic`;
  return (
    <SettingsRow
      {...searchableSetting("codedesk-interface")}
      devicePreference
      description={gt`Classic shows threads full width. CodeDesk shows a scene with the thread over or beside it.`}
      resetAction={
        mode !== DEFAULT_CODEDESK_MODE ? (
          <SettingResetButton
            ariaLabel={gt`Reset interface mode to default`}
            onClick={() => void setCodeDeskMode(DEFAULT_CODEDESK_MODE)}
          />
        ) : null
      }
      control={
        <div className="w-full sm:w-40">
          <Select
            value={mode}
            onValueChange={(value) => {
              if (value === "classic" || value === "codedesk") void setCodeDeskMode(value);
            }}
          >
            <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`Interface mode`}>
              <SelectValue>{mode === "codedesk" ? "CodeDesk" : classicLabel}</SelectValue>
            </SelectTrigger>
            <SelectPopup align="end" alignItemWithTrigger={false}>
              <SelectItem value="classic">{gt`Classic (default)`}</SelectItem>
              <SelectItem value="codedesk">CodeDesk</SelectItem>
            </SelectPopup>
          </Select>
        </div>
      }
    />
  );
}
