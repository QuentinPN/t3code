import type { CodeDeskPet } from "@t3tools/contracts";
import { useGT } from "gt-react";

import { Input } from "../../../components/ui/input";
import { SharedTooltipTrigger } from "../../../components/ui/shared-tooltip";
import { choiceKey, PET_CHOICES, petChoiceOf, type PetChoice } from "../../art/pets-hd/species";
import { updateCodeDeskProfile, useCodeDeskProfile } from "../../data/profileStore";
import { petLabel } from "../pets";
import { PetPreview } from "./PetPreview";

const TILE_CLASS =
  "flex h-16 w-20 items-center justify-center rounded-lg border bg-background text-muted-foreground text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-pressed:border-foreground aria-pressed:bg-accent aria-pressed:text-foreground disabled:pointer-events-none disabled:opacity-64";

const petOf = (choice: PetChoice, name: string | undefined): CodeDeskPet => ({
  species: choice.kind,
  ...("variant" in choice ? { variant: choice.variant } : {}),
  ...(name ? { name } : {}),
});

export const setPet = (pet: CodeDeskPet | null) =>
  void updateCodeDeskProfile((current) => ({ ...current, pet }));

/** The pet's species, or none: in the Home settings and the team editor. */
export function PetPicker() {
  const gt = useGT();
  const { profile, writable } = useCodeDeskProfile();
  const { pet } = profile;
  const chosen = pet ? choiceKey(petChoiceOf(pet)) : null;
  return (
    <div role="group" aria-label={gt`Species`} className="flex flex-wrap gap-2">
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
  );
}

export function PetNameInput({ className }: { className?: string }) {
  const gt = useGT();
  const { profile, writable } = useCodeDeskProfile();
  const { pet } = profile;
  return (
    <Input
      key={pet?.name ?? ""}
      size="sm"
      className={className}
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
  );
}
