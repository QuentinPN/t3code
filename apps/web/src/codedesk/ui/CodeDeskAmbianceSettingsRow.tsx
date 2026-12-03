import {
  DEFAULT_CODEDESK_AMBIANCE,
  DEFAULT_CODEDESK_AMBIANCE_CHOICE,
  type CodeDeskAmbianceMode,
} from "@t3tools/contracts";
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
import { updateCodeDeskProfile, useCodeDeskProfile } from "../data/profileStore";
import { AMBIANCE_IDS } from "../art/ambiances/index";
import { ambianceLabel } from "./ambiances";

export function CodeDeskAmbianceSettingsRow() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const { profile, writable } = useCodeDeskProfile();
  const { mode, same } = profile.ambiance;
  const modeLabels: Readonly<Record<CodeDeskAmbianceMode, string>> = {
    random: gt`Random per room (default)`,
    same: gt`Same in every room`,
    perProject: gt`Chosen per room`,
  };
  const sameId = AMBIANCE_IDS.includes(same) ? same : DEFAULT_CODEDESK_AMBIANCE;
  const update = (change: Partial<typeof profile.ambiance>) =>
    void updateCodeDeskProfile((current) => ({
      ...current,
      ambiance: { ...current.ambiance, ...change },
    }));
  const isDefault =
    mode === DEFAULT_CODEDESK_AMBIANCE_CHOICE.mode &&
    same === DEFAULT_CODEDESK_AMBIANCE_CHOICE.same;
  return (
    <SettingsRow
      {...searchableSetting("codedesk-ambiance")}
      description={gt`How project rooms are decorated. Right-click a room in the scene to choose its own.`}
      resetAction={
        writable && !isDefault ? (
          <SettingResetButton
            ariaLabel={gt`Reset room ambiance to default`}
            onClick={() =>
              update({
                mode: DEFAULT_CODEDESK_AMBIANCE_CHOICE.mode,
                same: DEFAULT_CODEDESK_AMBIANCE_CHOICE.same,
              })
            }
          />
        ) : null
      }
      control={
        <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:flex-nowrap">
          <div className="w-full sm:w-48">
            <Select
              value={mode}
              disabled={!writable}
              onValueChange={(value) => {
                if (value === "random" || value === "same" || value === "perProject") {
                  update({ mode: value });
                }
              }}
            >
              <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`Room ambiance`}>
                <SelectValue>{modeLabels[mode]}</SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                <SelectItem value="random">{modeLabels.random}</SelectItem>
                <SelectItem value="same">{modeLabels.same}</SelectItem>
                <SelectItem value="perProject">{modeLabels.perProject}</SelectItem>
              </SelectPopup>
            </Select>
          </div>
          {mode === "same" ? (
            <div className="w-full sm:w-40">
              <Select
                value={sameId}
                disabled={!writable}
                onValueChange={(value) => {
                  if (typeof value === "string") update({ same: value });
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="w-full min-w-0"
                  aria-label={gt`Ambiance of every room`}
                >
                  <SelectValue>{ambianceLabel(gt, sameId)}</SelectValue>
                </SelectTrigger>
                <SelectPopup align="end" alignItemWithTrigger={false}>
                  {AMBIANCE_IDS.map((id) => (
                    <SelectItem key={id} value={id}>
                      {ambianceLabel(gt, id)}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>
          ) : null}
        </div>
      }
    />
  );
}
