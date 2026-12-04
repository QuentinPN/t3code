import { useGT } from "gt-react";

import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { SettingResetButton, SettingsRow } from "../../components/settings/settingsLayout";
import {
  type SettingsSearchItemId,
  useSearchableSetting,
} from "../../components/settings/settingsSearch";
import { useSidebarDisplay, useThreadDisplay, type WindowDisplay } from "../data/deviceStore";

export function CodeDeskThreadDisplaySettingsRow() {
  const gt = useGT();
  const [display, setDisplay] = useThreadDisplay();
  return (
    <CodeDeskDisplaySettingsRow
      settingId="codedesk-thread-display"
      display={display}
      onChange={setDisplay}
      description={gt`Floating window shows the thread in a glass window over the scene. Side panel shows it beside the scene.`}
      resetLabel={gt`Reset thread display to default`}
      selectLabel={gt`Thread display`}
    />
  );
}

export function CodeDeskSidebarDisplaySettingsRow() {
  const gt = useGT();
  const [display, setDisplay] = useSidebarDisplay();
  return (
    <CodeDeskDisplaySettingsRow
      settingId="codedesk-sidebar-display"
      display={display}
      onChange={setDisplay}
      description={gt`Floating window shows the thread list in a glass window over the scene. Side panel docks it on the left, as in Classic.`}
      resetLabel={gt`Reset sidebar display to default`}
      selectLabel={gt`Sidebar display`}
    />
  );
}

function CodeDeskDisplaySettingsRow({
  settingId,
  display,
  onChange,
  description,
  resetLabel,
  selectLabel,
}: {
  settingId: SettingsSearchItemId;
  display: WindowDisplay;
  onChange: (display: WindowDisplay) => void;
  description: string;
  resetLabel: string;
  selectLabel: string;
}) {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const windowLabel = gt`Floating window`;
  const panelLabel = gt`Side panel`;
  return (
    <SettingsRow
      {...searchableSetting(settingId)}
      devicePreference
      description={description}
      resetAction={
        display !== "window" ? (
          <SettingResetButton ariaLabel={resetLabel} onClick={() => onChange("window")} />
        ) : null
      }
      control={
        <div className="w-full sm:w-40">
          <Select
            value={display}
            onValueChange={(value) => {
              if (value === "window" || value === "panel") onChange(value);
            }}
          >
            <SelectTrigger size="sm" className="w-full min-w-0" aria-label={selectLabel}>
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
