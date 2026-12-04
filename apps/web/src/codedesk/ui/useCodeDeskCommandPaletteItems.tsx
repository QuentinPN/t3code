import { scopedProjectKey, scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import {
  LayoutPanelLeftIcon,
  PinIcon,
  PinOffIcon,
  RotateCcwIcon,
  UsersRoundIcon,
} from "lucide-react";

import {
  ITEM_ICON_CLASS,
  type CommandPaletteActionItem,
} from "../../components/CommandPalette.logic";
import { resetToolbarLayout, togglePinnedOnly, usePinnedOnly } from "../data/deviceStore";
import {
  setProjectPinned,
  toggleCodeDeskMode,
  useCodeDeskMode,
  useCodeDeskProfile,
} from "../data/profileStore";
import { TEAM_EDITOR_LOCATION } from "./team/teamEditor";

/** `activeThread`: the thread on screen, whose project room the pin items act on. */
export function useCodeDeskCommandPaletteItems(
  activeThread: { readonly environmentId: EnvironmentId; readonly projectId: ProjectId } | null,
): readonly CommandPaletteActionItem[] {
  const gt = useGT();
  const navigate = useNavigate();
  const mode = useCodeDeskMode();
  const { profile, writable } = useCodeDeskProfile();
  const [pinnedOnly] = usePinnedOnly();
  const items: CommandPaletteActionItem[] = [
    {
      kind: "action",
      value: "action:codedesk-toggle",
      searchTerms: ["codedesk", "classic", "interface", "layout", "scene", "mode"],
      title: mode === "codedesk" ? gt`Switch to Classic interface` : gt`Switch to CodeDesk`,
      icon: <LayoutPanelLeftIcon className={ITEM_ICON_CLASS} />,
      shortcutCommand: "codedesk.toggle",
      run: toggleCodeDeskMode,
    },
    {
      kind: "action",
      value: "action:codedesk-team",
      searchTerms: ["codedesk", "team", "crew", "members", "characters", "look"],
      title: gt`CodeDesk: Team`,
      icon: <UsersRoundIcon className={ITEM_ICON_CLASS} />,
      run: async () => {
        await navigate(TEAM_EDITOR_LOCATION);
      },
    },
  ];
  if (mode !== "codedesk") return items;
  items.push({
    kind: "action",
    value: "action:codedesk-pinned-only",
    searchTerms: ["codedesk", "pinned", "rooms", "filter", "show", "hide"],
    title: gt`CodeDesk: Show pinned rooms only`,
    icon: <PinIcon className={ITEM_ICON_CLASS} />,
    checked: pinnedOnly,
    run: async () => togglePinnedOnly(),
  });
  items.push({
    kind: "action",
    value: "action:codedesk-reset-toolbar",
    searchTerms: ["codedesk", "toolbar", "reset", "layout", "move", "blocks"],
    title: gt`CodeDesk: Reset toolbar layout`,
    icon: <RotateCcwIcon className={ITEM_ICON_CLASS} />,
    run: async () => resetToolbarLayout(),
  });
  if (activeThread && writable) {
    const projectKey = scopedProjectKey(
      scopeProjectRef(activeThread.environmentId, activeThread.projectId),
    );
    const pinned = profile.pinnedProjects.includes(projectKey);
    items.push({
      kind: "action",
      value: "action:codedesk-pin-room",
      searchTerms: ["codedesk", "pin", "unpin", "room", "project"],
      title: pinned ? gt`CodeDesk: Unpin this thread's room` : gt`CodeDesk: Pin this thread's room`,
      icon: pinned ? (
        <PinOffIcon className={ITEM_ICON_CLASS} />
      ) : (
        <PinIcon className={ITEM_ICON_CLASS} />
      ),
      run: async () => {
        await setProjectPinned(projectKey, !pinned);
      },
    });
  }
  return items;
}
