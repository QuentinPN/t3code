import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { LayoutPanelLeftIcon, UsersRoundIcon } from "lucide-react";

import {
  ITEM_ICON_CLASS,
  type CommandPaletteActionItem,
} from "../../components/CommandPalette.logic";
import { toggleCodeDeskMode, useCodeDeskMode } from "../data/profileStore";

export function useCodeDeskCommandPaletteItems(): readonly CommandPaletteActionItem[] {
  const gt = useGT();
  const navigate = useNavigate();
  const mode = useCodeDeskMode();
  return [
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
        await navigate({ to: "/settings/codedesk", hash: "codedesk-team" });
      },
    },
  ];
}
