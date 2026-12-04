import type { ContextMenuItem, ContextMenuSource } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";

import { readLocalApi } from "../../localApi";
import { updateCodeDeskProfile, useCodeDeskProfile } from "../data/profileStore";
import { assignMember } from "../model/crew";
import { TEAM_EDITOR_LOCATION } from "./team/teamEditor";

type CharacterAction = "open" | "team" | `assign:${string}`;

/**
 * The menu of a character in the scene: open its thread, or put a team member on it. The user
 * (`self`) is at home and never on a thread, so it is not offered.
 */
export function useCharacterContextMenu({
  presentThreadKeys,
  openThread,
}: {
  /** The threads in the scene: a member put on another thread leaves the one it held. */
  presentThreadKeys: readonly string[];
  openThread: (threadKey: string) => void;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const { profile, writable } = useCodeDeskProfile();
  const members = profile.crew.filter((member) => !member.self);

  return async (
    threadKey: string,
    point: { x: number; y: number },
    source?: ContextMenuSource,
  ): Promise<void> => {
    const items: ContextMenuItem<CharacterAction>[] = [{ id: "open", label: gt`Open thread` }];
    if (writable)
      items.push({
        id: "team",
        label: gt`Assign team member`,
        children:
          members.length > 0
            ? members.map((member) => ({
                id: `assign:${member.id}` as const,
                label: member.name.trim() || gt`Unnamed`,
                checked: profile.assignments[threadKey] === member.id,
              }))
            : [{ id: "team", label: gt`Add team members…` }],
      });
    const picked = await readLocalApi()?.contextMenu.show(items, point, source);
    if (!picked) return;
    if (picked === "open") return openThread(threadKey);
    if (picked === "team") {
      await navigate(TEAM_EDITOR_LOCATION);
      return;
    }
    const memberId = picked.slice("assign:".length);
    await updateCodeDeskProfile((current) =>
      assignMember(current, memberId, threadKey, presentThreadKeys),
    );
  };
}
