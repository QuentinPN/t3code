import type { CodeDeskMode } from "@t3tools/contracts";

import {
  getClientSettings,
  updateClientSettings,
  useClientSettings,
} from "../../hooks/useSettings";

// The only CodeDesk module that touches client settings. The mode stays on this device; the
// profile (`codedeskProfile`) gets its read/update pair here once a feature reads it, so a later
// server sync changes only this module.

export function useCodeDeskMode(): CodeDeskMode {
  return useClientSettings((settings) => settings.codedeskMode);
}

export function readCodeDeskMode(): CodeDeskMode {
  return getClientSettings().codedeskMode;
}

export function setCodeDeskMode(mode: CodeDeskMode): Promise<void> {
  return updateClientSettings({ codedeskMode: mode });
}

export function toggleCodeDeskMode(): Promise<void> {
  return setCodeDeskMode(readCodeDeskMode() === "codedesk" ? "classic" : "codedesk");
}
