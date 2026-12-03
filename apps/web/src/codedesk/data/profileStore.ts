import {
  DEFAULT_CODEDESK_PROFILE,
  isUnreadableCodeDeskProfile,
  type CodeDeskMode,
  type CodeDeskProfile,
  type StoredCodeDeskProfile,
} from "@t3tools/contracts";

import {
  getClientSettings,
  persistClientSettingsUpdate,
  updateClientSettings,
  useClientSettings,
} from "../../hooks/useSettings";

// The only CodeDesk module that touches client settings. The mode stays on this device; the
// profile is meant to sync later, which then changes only this module.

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

// A profile this version cannot read (a newer one) shows as the default and is never written over.
const profileOf = (stored: StoredCodeDeskProfile): CodeDeskProfile =>
  isUnreadableCodeDeskProfile(stored) ? DEFAULT_CODEDESK_PROFILE : stored;

/** The profile, and whether CodeDesk may change it. */
export function useCodeDeskProfile(): {
  readonly profile: CodeDeskProfile;
  readonly writable: boolean;
} {
  const stored = useClientSettings((settings) => settings.codedeskProfile);
  return { profile: profileOf(stored), writable: !isUnreadableCodeDeskProfile(stored) };
}

/**
 * A function update applies to the latest stored profile, after hydration, so none is lost.
 * Resolves to false, writing nothing, when the stored profile is one this version cannot read.
 */
export async function updateCodeDeskProfile(
  update: Partial<CodeDeskProfile> | ((profile: CodeDeskProfile) => CodeDeskProfile),
): Promise<boolean> {
  let written = false;
  await persistClientSettingsUpdate((settings) => {
    const stored = settings.codedeskProfile;
    written = !isUnreadableCodeDeskProfile(stored);
    if (isUnreadableCodeDeskProfile(stored)) return settings;
    const codedeskProfile =
      typeof update === "function" ? update(stored) : { ...stored, ...update };
    return { ...settings, codedeskProfile };
  });
  return written;
}

export function setProjectPinned(projectKey: string, pinned: boolean): Promise<boolean> {
  return updateCodeDeskProfile((profile) => {
    const others = profile.pinnedProjects.filter((key) => key !== projectKey);
    return { ...profile, pinnedProjects: pinned ? [...others, projectKey] : others };
  });
}
