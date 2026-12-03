// Which ambiance each project room has, from the profile's choice. Pure: the registered ambiance
// ids come in, so a stored id this build does not draw falls back instead of failing.
import { DEFAULT_CODEDESK_AMBIANCE, type CodeDeskAmbianceChoice } from "@t3tools/contracts";

import { hashOf } from "./hash.ts";

const registered = (ids: readonly string[], id: string | undefined) =>
  id !== undefined && ids.includes(id) ? id : undefined;

/** The same for a project on every device, though registering an ambiance may change it. */
const randomPick = (projectKey: string, ids: readonly string[]) =>
  ids[hashOf(projectKey) % ids.length] ?? DEFAULT_CODEDESK_AMBIANCE;

/** The ambiance of a project's room, one of `ids` (the default one when there are none). */
export function ambianceOf(
  projectKey: string,
  choice: CodeDeskAmbianceChoice,
  ids: readonly string[],
): string {
  switch (choice.mode) {
    case "same":
      return registered(ids, choice.same) ?? DEFAULT_CODEDESK_AMBIANCE;
    case "perProject":
      return registered(ids, choice.perProject[projectKey]) ?? randomPick(projectKey, ids);
    case "random":
      return randomPick(projectKey, ids);
  }
}

/**
 * The choice once `id` is picked for one room: the per-project mode, every other room in
 * `shownProjectKeys` keeping the ambiance it had. Null when the room already has it.
 */
export function pickAmbiance(
  choice: CodeDeskAmbianceChoice,
  projectKey: string,
  id: string,
  ids: readonly string[],
  shownProjectKeys: readonly string[],
): CodeDeskAmbianceChoice | null {
  if (ambianceOf(projectKey, choice, ids) === id) return null;
  const kept =
    choice.mode === "perProject"
      ? []
      : shownProjectKeys.map((key) => [key, ambianceOf(key, choice, ids)] as const);
  return {
    ...choice,
    mode: "perProject",
    perProject: { ...choice.perProject, ...Object.fromEntries(kept), [projectKey]: id },
  };
}
