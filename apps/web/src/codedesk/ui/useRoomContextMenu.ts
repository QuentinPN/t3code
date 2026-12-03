import type { ContextMenuItem, ContextMenuSource } from "@t3tools/contracts";
import { useGT } from "gt-react";

import { readLocalApi } from "../../localApi";
import { setProjectPinned, updateCodeDeskProfile, useCodeDeskProfile } from "../data/profileStore";
import { pickAmbiance } from "../model/ambiance";
import type { ProjectRoom } from "../model/office";
import { AMBIANCE_IDS } from "../art/ambiances/index";
import { ambianceLabel } from "./ambiances";

type RoomAction = "pin" | "unpin" | "ambiance" | `ambiance:${string}`;

/**
 * The menu of a project room in the scene: pin or unpin it, pick its ambiance. Picking one keeps
 * every other room of the office in the ambiance it has.
 */
export function useRoomContextMenu(officeProjectKeys: readonly string[]) {
  const gt = useGT();
  const { writable } = useCodeDeskProfile();

  return async (
    room: ProjectRoom,
    point: { x: number; y: number },
    source?: ContextMenuSource,
  ): Promise<void> => {
    if (!writable) return;
    const items: ContextMenuItem<RoomAction>[] = [
      room.pinned ? { id: "unpin", label: gt`Unpin room` } : { id: "pin", label: gt`Pin room` },
      {
        id: "ambiance",
        label: gt`Ambiance`,
        children: AMBIANCE_IDS.map((id) => ({
          id: `ambiance:${id}` as const,
          label: ambianceLabel(gt, id),
          checked: room.ambiance === id,
        })),
      },
    ];
    const picked = await readLocalApi()?.contextMenu.show(items, point, source);
    if (!picked || picked === "ambiance") return;
    if (picked === "pin" || picked === "unpin") {
      await setProjectPinned(room.key, picked === "pin");
      return;
    }
    const id = picked.slice("ambiance:".length);
    await updateCodeDeskProfile((current) => {
      const ambiance = pickAmbiance(
        current.ambiance,
        room.key,
        id,
        AMBIANCE_IDS,
        officeProjectKeys,
      );
      return ambiance ? { ...current, ambiance } : current;
    });
  };
}
