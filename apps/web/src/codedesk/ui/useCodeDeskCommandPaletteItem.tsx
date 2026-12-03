import { useGT } from "gt-react";
import { LayoutPanelLeftIcon } from "lucide-react";

import {
  ITEM_ICON_CLASS,
  type CommandPaletteActionItem,
} from "../../components/CommandPalette.logic";
import { toggleCodeDeskMode, useCodeDeskMode } from "../data/profileStore";

export function useCodeDeskCommandPaletteItem(): CommandPaletteActionItem {
  const gt = useGT();
  const mode = useCodeDeskMode();
  return {
    kind: "action",
    value: "action:codedesk-toggle",
    searchTerms: ["codedesk", "classic", "interface", "layout", "scene", "mode"],
    title: mode === "codedesk" ? gt`Switch to Classic interface` : gt`Switch to CodeDesk`,
    icon: <LayoutPanelLeftIcon className={ITEM_ICON_CLASS} />,
    shortcutCommand: "codedesk.toggle",
    run: toggleCodeDeskMode,
  };
}
