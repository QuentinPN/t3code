import { DEFAULT_CODEDESK_HOME, DEFAULT_CODEDESK_PET, type CodeDeskPet } from "@t3tools/contracts";
import { useGT } from "gt-react";

import {
  SettingResetButton,
  SettingsRow,
  SettingsSection,
} from "../../../components/settings/settingsLayout";
import { useSearchableSetting } from "../../../components/settings/settingsSearch";
import { Input } from "../../../components/ui/input";
import { SharedTooltipTrigger } from "../../../components/ui/shared-tooltip";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../../../components/ui/select";
import { HOME_IDS } from "../../art/home/index";
import { choiceKey, PET_CHOICES, petChoiceOf, type PetChoice } from "../../art/pets-hd/species";
import { updateCodeDeskProfile, useCodeDeskProfile } from "../../data/profileStore";
import { homeLabel, petLabel } from "../pets";
import { PetPreview } from "./PetPreview";

const TILE_CLASS =
  "flex h-16 w-20 items-center justify-center rounded-lg border bg-background text-muted-foreground text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-pressed:border-foreground aria-pressed:bg-accent aria-pressed:text-foreground disabled:pointer-events-none disabled:opacity-64";

const petOf = (choice: PetChoice, name: string | undefined): CodeDeskPet => ({
  species: choice.kind,
  ...("variant" in choice ? { variant: choice.variant } : {}),
  ...(name ? { name } : {}),
});

const setPet = (pet: CodeDeskPet | null) =>
  void updateCodeDeskProfile((current) => ({ ...current, pet }));

/** The room the user's own character works in, and the pet that lives there with them. */
export function CodeDeskHomeSection() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const { profile, writable } = useCodeDeskProfile();
  const homeId = HOME_IDS.find((id) => id === profile.home) ?? DEFAULT_CODEDESK_HOME;
  const { pet } = profile;
  const chosen = pet ? choiceKey(petChoiceOf(pet)) : null;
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
        control={
          <Input
            key={pet?.name ?? ""}
            size="sm"
            className="w-full sm:w-48"
            aria-label={gt`Pet name`}
            placeholder={gt`Its name`}
            maxLength={24}
            defaultValue={pet?.name ?? ""}
            disabled={!writable || pet === null}
            onBlur={(event) => {
              const typed = event.currentTarget.value.trim();
              if (!pet || typed === (pet.name ?? "")) return;
              const { name: _name, ...rest } = pet;
              setPet(typed ? { ...rest, name: typed } : rest);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
        }
      >
        <div role="group" aria-label={gt`Species`} className="flex flex-wrap gap-2 pt-3 pb-2">
          <button
            type="button"
            aria-pressed={pet === null}
            disabled={!writable}
            className={TILE_CLASS}
            onClick={() => setPet(null)}
          >
            {gt`No pet`}
          </button>
          {PET_CHOICES.map((choice) => {
            const label = petLabel(gt, choice);
            return (
              <SharedTooltipTrigger
                key={choiceKey(choice)}
                label={label}
                render={
                  <button
                    type="button"
                    aria-label={label}
                    aria-pressed={chosen === choiceKey(choice)}
                    disabled={!writable}
                    className={TILE_CLASS}
                    onClick={() => setPet(petOf(choice, pet?.name))}
                  />
                }
              >
                <PetPreview choice={choice} scale={2} />
              </SharedTooltipTrigger>
            );
          })}
        </div>
      </SettingsRow>
    </SettingsSection>
  );
}
