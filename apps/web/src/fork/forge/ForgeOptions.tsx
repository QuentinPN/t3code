import { msg, useGT, useMessages } from "gt-react";
import { useState } from "react";

import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { Switch } from "../../components/ui/switch";
import { SettingsRow } from "../../components/settings/settingsLayout";
import { saveForgeSettings, useForgeSettings, type ForgeSettings } from "./config";
import {
  DAYS_IN_MONTH,
  EVENT_IDS,
  SEASON_IDS,
  THEME_IDS,
  type EventId,
  type SeasonId,
  type ThemeId,
} from "./look";

const THEME_NAMES: Record<ThemeId, string> = {
  classic: msg("Classic"),
  futurist: msg("Futurist"),
  pirate: msg("Pirate"),
  viking: msg("Viking"),
  steampunk: msg("Steampunk"),
};
const SEASON_NAMES: Record<SeasonId, string> = {
  spring: msg("Spring"),
  summer: msg("Summer"),
  autumn: msg("Autumn"),
  winter: msg("Winter"),
};
const EVENT_NAMES: Record<EventId, string> = {
  birthday: msg("Birthday"),
  christmas: msg("Christmas"),
  halloween: msg("Halloween"),
  easter: msg("Easter"),
  stpatrick: msg("St. Patrick's Day"),
  newyear: msg("New Year"),
  valentine: msg("Valentine's Day"),
  bastille: msg("Bastille Day"),
};

interface Choice {
  readonly value: string;
  readonly label: string;
}

function ChoiceSelect({
  label,
  value,
  choices,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly choices: readonly Choice[];
  readonly onChange: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={(next) => next !== null && onChange(next)}>
      <SelectTrigger size="sm" className="w-full sm:w-48" aria-label={label}>
        <SelectValue>{choices.find((choice) => choice.value === value)?.label}</SelectValue>
      </SelectTrigger>
      <SelectPopup align="end" alignItemWithTrigger={false}>
        {choices.map((choice) => (
          <SelectItem hideIndicator key={choice.value} value={choice.value}>
            {choice.label}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

function BirthdayPicker({ settings }: { readonly settings: ForgeSettings }) {
  const gt = useGT();
  const [savedMonth, savedDay] = settings.birthday?.split("-").map(Number) ?? [];
  const [draft, setDraft] = useState({ month: savedMonth ?? 0, day: savedDay ?? 0 });
  const maxDay = draft.month ? (DAYS_IN_MONTH[draft.month - 1] ?? 31) : 31;
  const set = (next: { month: number; day: number }) => {
    const day = Math.min(next.day, next.month ? (DAYS_IN_MONTH[next.month - 1] ?? 31) : 31);
    setDraft({ month: next.month, day });
    saveForgeSettings(settings, {
      birthday: next.month && day ? `${pad(next.month)}-${pad(day)}` : null,
    });
  };
  const none = { value: "0", label: gt`None` };
  const months = Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1),
    label: new Date(2000, i, 1).toLocaleDateString(undefined, { month: "long" }),
  }));
  const days = Array.from({ length: maxDay }, (_, i) => ({
    value: String(i + 1),
    label: String(i + 1),
  }));
  return (
    <div className="flex items-center gap-1">
      <ChoiceSelect
        label={gt`Birthday day`}
        value={String(draft.day)}
        choices={[none, ...days]}
        onChange={(value) => set({ month: draft.month, day: Number(value) })}
      />
      <ChoiceSelect
        label={gt`Birthday month`}
        value={String(draft.month)}
        choices={[none, ...months]}
        onChange={(value) => set({ month: Number(value), day: draft.day })}
      />
    </div>
  );
}

/** The forge's look and placement, under the extension's row. */
export function ForgeOptions() {
  const gt = useGT();
  const m = useMessages();
  const settings = useForgeSettings();
  const save = (patch: Partial<ForgeSettings>) => saveForgeSettings(settings, patch);
  const themes = THEME_IDS.map((id) => ({ value: id, label: m(THEME_NAMES[id]) }));
  const pick = <T extends string>(ids: readonly T[], value: string) =>
    ids.find((id) => id === value);

  return (
    <>
      <SettingsRow
        title={gt`Show the forge`}
        control={
          <Switch
            checked={settings.visible}
            onCheckedChange={(checked) => save({ visible: Boolean(checked) })}
            aria-label={gt`Show the forge`}
          />
        }
      />
      <SettingsRow
        title={gt`Forge room`}
        description={gt`Fill the whole chat or board with the forge instead of a strip above the composer.`}
        control={
          <Switch
            checked={settings.mode === "room"}
            onCheckedChange={(checked) => save({ mode: checked ? "room" : "strip" })}
            aria-label={gt`Forge room`}
          />
        }
      />
      <SettingsRow
        title={gt`Theme`}
        control={
          <ChoiceSelect
            label={gt`Theme`}
            value={settings.theme}
            choices={[...themes, { value: "random", label: gt`Random per thread` }]}
            onChange={(value) =>
              save({ theme: value === "random" ? "random" : (pick(THEME_IDS, value) ?? "classic") })
            }
          />
        }
      />
      <SettingsRow
        title={gt`Board theme`}
        control={
          <ChoiceSelect
            label={gt`Board theme`}
            value={settings.boardTheme}
            choices={[{ value: "same", label: gt`Same as chat` }, ...themes]}
            onChange={(value) => save({ boardTheme: pick(THEME_IDS, value) ?? "same" })}
          />
        }
      />
      <SettingsRow
        title={gt`Season`}
        control={
          <ChoiceSelect
            label={gt`Season`}
            value={settings.season}
            choices={[
              { value: "auto", label: gt`Auto by date` },
              { value: "off", label: gt`Off` },
              ...SEASON_IDS.map((id) => ({ value: id, label: m(SEASON_NAMES[id]) })),
            ]}
            onChange={(value) =>
              save({ season: value === "off" ? "off" : (pick(SEASON_IDS, value) ?? "auto") })
            }
          />
        }
      />
      <SettingsRow
        title={gt`Event`}
        description={gt`Dated events dress the forge on their days. Pick one to preview it now.`}
        control={
          <ChoiceSelect
            label={gt`Event`}
            value={settings.event}
            choices={[
              { value: "auto", label: gt`Auto by date` },
              { value: "off", label: gt`Off` },
              ...EVENT_IDS.map((id) => {
                const name = m(EVENT_NAMES[id]);
                return { value: id, label: gt`${{ name }} (preview)` };
              }),
            ]}
            onChange={(value) =>
              save({ event: value === "off" ? "off" : (pick(EVENT_IDS, value) ?? "auto") })
            }
          />
        }
      />
      <SettingsRow
        title={gt`Birthday`}
        description={gt`On this day the dwarves wear party hats.`}
        control={<BirthdayPicker settings={settings} />}
      />
    </>
  );
}
