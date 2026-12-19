import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useEffect, useEffectEvent } from "react";

import { useClientSettingsHydrated } from "../../hooks/useSettings";
import { environmentThreadShells } from "../../state/threads";
import { liveShellEnvironmentIdsAtom } from "../../state/shell";
import { resolveCast, type CastEntry, type CastInput } from "../model/crew";
import { characterStateOf, type ThreadInput } from "../model/presence";
import { updateCodeDeskProfile, useCodeDeskProfile } from "./profileStore";
import { shareCast, unshareCast } from "./sharedCast";

/** Who each present thread's character is; new automatic assignments are saved to the profile. */
export function useCast(
  threads: readonly ThreadInput[],
  now: number,
): ReadonlyMap<string, CastEntry> {
  const { profile, writable } = useCodeDeskProfile();
  const hydrated = useClientSettingsHydrated();
  // The full lists (tag-filtered and archived threads included) tell a deleted thread from a hidden one.
  const allShells = useAtomValue(environmentThreadShells.threadShellsAtom);
  const liveEnvironmentIds = useAtomValue(liveShellEnvironmentIdsAtom);

  const createdAtByKey = new Map<string, number>();
  const knownThreadKeys = new Set<string>();
  for (const shell of allShells) {
    const key = scopedThreadKey(scopeThreadRef(shell.environmentId, shell.id));
    createdAtByKey.set(key, Date.parse(shell.createdAt) || 0);
    if (shell.archivedAt === null && shell.deletedAt === null) knownThreadKeys.add(key);
  }
  const castInput: Omit<CastInput, "crew" | "assignments"> = {
    presentThreads: threads
      .filter((thread) => characterStateOf(thread, now) !== null)
      .map(({ key }) => ({ key, createdAt: createdAtByKey.get(key) ?? 0 })),
    known: { environmentIds: liveEnvironmentIds, threadKeys: knownThreadKeys },
  };
  const { castByThread, assignmentsToPersist } = resolveCast({ ...profile, ...castInput });
  const pending =
    hydrated && writable && assignmentsToPersist ? JSON.stringify(assignmentsToPersist) : null;

  const save = useEffectEvent(() => {
    void updateCodeDeskProfile((current) => {
      const resolved = resolveCast({ ...current, ...castInput }).assignmentsToPersist;
      return resolved ? { ...current, assignments: resolved } : current;
    });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Saves to the external settings store; once saved the assignments resolve to null, so this does not loop.
  useEffect(() => {
    if (pending !== null) save();
  }, [pending]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands the cast to the thread list and header, which render outside the scene.
  useEffect(() => shareCast(castByThread), [castByThread]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Without a scene no one is in the office, so the list and header name no one.
  useEffect(() => unshareCast, []);

  return castByThread;
}
