import { useGT } from "gt-react";

import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { Switch } from "../../components/ui/switch";
import { SettingResetButton, SettingsRow } from "../../components/settings/settingsLayout";
import { useSearchableSetting } from "../../components/settings/settingsSearch";
import { updateCodeDeskProfile, useCodeDeskProfile } from "../data/profileStore";
import { TRIED_HOURS, isTriedHour, tryHour, useTriedHour, type TriedHour } from "../data/triedHour";

const REAL_TIME = "real";
const HOURS = Object.keys(TRIED_HOURS).filter(isTriedHour);

export function CodeDeskNamesSettingsRow() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const { profile, writable } = useCodeDeskProfile();
  return (
    <SettingsRow
      {...searchableSetting("codedesk-names")}
      description={gt`Shows a character's name tag only while the pointer is on it.`}
      control={
        <Switch
          checked={profile.hideNames}
          disabled={!writable}
          onCheckedChange={(checked) => void updateCodeDeskProfile({ hideNames: checked })}
          aria-label={gt`Hide names`}
        />
      }
    />
  );
}

export function CodeDeskLifeSettingsRows() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const { profile, writable } = useCodeDeskProfile();
  const tried = useTriedHour();
  const realTimeLabel = gt`Real time`;
  const hourLabels: Readonly<Record<TriedHour, string>> = {
    morning: gt`Morning`,
    noon: gt`Noon`,
    evening: gt`Evening`,
    night: gt`Night`,
  };
  return (
    <>
      <SettingsRow
        {...searchableSetting("codedesk-office-life")}
        description={gt`Free members of your team drop by the rooms now and then to chat.`}
        control={
          <Switch
            checked={profile.officeLife}
            disabled={!writable}
            onCheckedChange={(checked) => void updateCodeDeskProfile({ officeLife: checked })}
            aria-label={gt`Office life`}
          />
        }
      />
      <SettingsRow
        {...searchableSetting("codedesk-try-hour")}
        description={gt`Shows the rooms in the light of another hour until the app is reloaded. Nothing is saved.`}
        resetAction={
          tried !== null ? (
            <SettingResetButton ariaLabel={gt`Back to real time`} onClick={() => tryHour(null)} />
          ) : null
        }
        control={
          <div className="w-full sm:w-48">
            <Select
              value={tried ?? REAL_TIME}
              onValueChange={(value) => {
                if (value === REAL_TIME) tryHour(null);
                else if (isTriedHour(value)) tryHour(value);
              }}
            >
              <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`Try an hour`}>
                <SelectValue>{tried === null ? realTimeLabel : hourLabels[tried]}</SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                <SelectItem value={REAL_TIME}>{realTimeLabel}</SelectItem>
                {HOURS.map((hour) => (
                  <SelectItem key={hour} value={hour}>
                    {hourLabels[hour]}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </div>
        }
      />
    </>
  );
}
