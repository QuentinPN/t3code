import { DEFAULT_CODEDESK_HOME, DEFAULT_CODEDESK_PET } from "@t3tools/contracts";
import { useGT } from "gt-react";

import {
  SettingResetButton,
  SettingsRow,
  SettingsSection,
} from "../../../components/settings/settingsLayout";
import { useSearchableSetting } from "../../../components/settings/settingsSearch";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../../../components/ui/select";
import { HOME_IDS } from "../../art/home/index";
import { updateCodeDeskProfile, useCodeDeskProfile } from "../../data/profileStore";
import { homeLabel } from "../pets";
import { PetNameInput, PetPicker, setPet } from "./PetPicker";

/** The room the user's own character works in, and the pet that lives there with them. */
export function CodeDeskHomeSection() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const { profile, writable } = useCodeDeskProfile();
  const homeId = HOME_IDS.find((id) => id === profile.home) ?? DEFAULT_CODEDESK_HOME;
  const { pet } = profile;
  const isDefaultPet =
    pet?.species === DEFAULT_CODEDESK_PET.species &&
    pet.variant === DEFAULT_CODEDESK_PET.variant &&
    !pet.name &&
    !pet.colors;

  return (
    <SettingsSection id="codedesk-home-section" title={gt`Home`}>
      <SettingsRow
        {...searchableSetting("codedesk-home")}
        description={gt`The room your own character works in, in the middle of the scene.`}
        resetAction={
          writable && profile.home !== DEFAULT_CODEDESK_HOME ? (
            <SettingResetButton
              ariaLabel={gt`Reset home to default`}
              onClick={() =>
                void updateCodeDeskProfile((current) => ({
                  ...current,
                  home: DEFAULT_CODEDESK_HOME,
                }))
              }
            />
          ) : null
        }
        control={
          <div className="w-full sm:w-48">
            <Select
              value={homeId}
              disabled={!writable}
              onValueChange={(value) => {
                if (typeof value === "string") {
                  void updateCodeDeskProfile((current) => ({ ...current, home: value }));
                }
              }}
            >
              <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`Home`}>
                <SelectValue>{homeLabel(gt, homeId)}</SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {HOME_IDS.map((id) => (
                  <SelectItem key={id} value={id}>
                    {homeLabel(gt, id)}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </div>
        }
      />
      <SettingsRow
        {...searchableSetting("codedesk-pet")}
        description={gt`It wanders round your home, naps, and comes to sit by you. Click it in the scene to pet it.`}
        resetAction={
          writable && !isDefaultPet ? (
            <SettingResetButton
              ariaLabel={gt`Reset pet to default`}
              onClick={() => setPet(DEFAULT_CODEDESK_PET)}
            />
          ) : null
        }
        control={<PetNameInput className="w-full sm:w-48" />}
      >
        <div className="pt-3 pb-2">
          <PetPicker />
        </div>
      </SettingsRow>
    </SettingsSection>
  );
}
