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
import { useThreadDisplay } from "../data/deviceStore";

export function CodeDeskThreadDisplaySettingsRow() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const [display, setDisplay] = useThreadDisplay();
  const windowLabel = gt`Floating window`;
  const panelLabel = gt`Side panel`;
  return (
    <SettingsRow
      {...searchableSetting("codedesk-thread-display")}
      devicePreference
      description={gt`Floating window shows the thread in a glass window over the scene. Side panel shows it beside the scene.`}
      resetAction={
        display !== "window" ? (
          <SettingResetButton
            ariaLabel={gt`Reset thread display to default`}
            onClick={() => setDisplay("window")}
          />
        ) : null
      }
      control={
        <div className="w-full sm:w-40">
          <Select
            value={display}
            onValueChange={(value) => {
              if (value === "window" || value === "panel") setDisplay(value);
            }}
          >
            <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`Thread display`}>
              <SelectValue>{display === "window" ? windowLabel : panelLabel}</SelectValue>
            </SelectTrigger>
            <SelectPopup align="end" alignItemWithTrigger={false}>
              <SelectItem value="window">{gt`Floating window (default)`}</SelectItem>
              <SelectItem value="panel">{panelLabel}</SelectItem>
            </SelectPopup>
          </Select>
        </div>
      }
    />
  );
}
