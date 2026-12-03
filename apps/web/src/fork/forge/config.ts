import * as Schema from "effect/Schema";

import { setForkExtensionConfig, useForkExtensionConfig } from "../extensions";
import { EVENT_IDS, parseBirthday, SEASON_IDS, THEME_IDS, type LookSettings } from "./look";

const FORGE_MODES = ["strip", "room"] as const;
export type ForgeMode = (typeof FORGE_MODES)[number];

const ForgeConfig = Schema.Struct({
  visible: Schema.optionalKey(Schema.Boolean),
  mode: Schema.optionalKey(Schema.Literals(FORGE_MODES)),
  theme: Schema.optionalKey(Schema.Literals([...THEME_IDS, "random"])),
  boardTheme: Schema.optionalKey(Schema.Literals([...THEME_IDS, "same"])),
  season: Schema.optionalKey(Schema.Literals([...SEASON_IDS, "auto", "off"])),
  event: Schema.optionalKey(Schema.Literals([...EVENT_IDS, "auto", "off"])),
  birthday: Schema.optionalKey(Schema.NullOr(Schema.String)),
});
type ForgeConfig = typeof ForgeConfig.Type;

export interface ForgeSettings extends LookSettings {
  readonly visible: boolean;
  readonly mode: ForgeMode;
}

const NO_CONFIG: ForgeConfig = {};

/** Stored options to the full settings, each missing one at its default. */
function resolveForgeSettings(stored: ForgeConfig): ForgeSettings {
  return {
    visible: stored.visible ?? true,
    mode: stored.mode ?? "strip",
    theme: stored.theme ?? "classic",
    boardTheme: stored.boardTheme ?? "same",
    season: stored.season ?? "auto",
    event: stored.event ?? "auto",
    birthday: parseBirthday(stored.birthday),
  };
}

export function useForgeSettings(): ForgeSettings {
  return resolveForgeSettings(useForkExtensionConfig("forge", ForgeConfig, NO_CONFIG));
}

export function saveForgeSettings(current: ForgeSettings, patch: Partial<ForgeSettings>) {
  setForkExtensionConfig("forge", { ...current, ...patch });
}
