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
import { tryFestival, useTriedFestival } from "../data/triedFestival";
import { FESTIVALS, isFestival } from "../model/festivals";
import { festivalLabel } from "./festivals";

const NONE = "none";

export function CodeDeskFestivalSettingsRows() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const { profile, writable } = useCodeDeskProfile();
  const tried = useTriedFestival();
  const noneLabel = gt({ context: "no festival tried" })`None`;
  return (
    <>
      <SettingsRow
        {...searchableSetting("codedesk-festivals")}
        description={gt`Dress the rooms and the team up for festivals and birthdays.`}
        control={
          <Switch
            checked={profile.festivals}
            disabled={!writable}
            onCheckedChange={(checked) => void updateCodeDeskProfile({ festivals: checked })}
            aria-label={gt`Festivals`}
          />
        }
      />
      <SettingsRow
        {...searchableSetting("codedesk-try-festival")}
        description={gt`Shows a festival in the scene until the app is reloaded. Nothing is saved.`}
        resetAction={
          tried !== null ? (
            <SettingResetButton
              ariaLabel={gt`Stop trying a festival`}
              onClick={() => tryFestival(null)}
            />
          ) : null
        }
        control={
          <div className="w-full sm:w-48">
            <Select
              value={tried ?? NONE}
              onValueChange={(value) => {
                if (value === NONE) tryFestival(null);
                else if (typeof value === "string" && isFestival(value)) tryFestival(value);
              }}
            >
              <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`Try a festival`}>
                <SelectValue>{tried === null ? noneLabel : festivalLabel(gt, tried)}</SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                <SelectItem value={NONE}>{noneLabel}</SelectItem>
                {FESTIVALS.map((festival) => (
                  <SelectItem key={festival} value={festival}>
                    {festivalLabel(gt, festival)}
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
