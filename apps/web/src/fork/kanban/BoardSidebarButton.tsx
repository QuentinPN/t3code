import { KanbanIcon } from "lucide-react";
import { useGT } from "gt-react";

import { SidebarHeaderIconButton } from "../../components/sidebar/SidebarThreadHeader";
import { useForkExtensionEnabled } from "../extensions";
import { toggleBoard } from "./boardStore";

/** Beside the sidebar's project filter; opens the board. */
export function BoardSidebarButton() {
  const gt = useGT();
  if (!useForkExtensionEnabled("kanban")) return null;
  return (
    <SidebarHeaderIconButton
      label={gt`Board`}
      tooltip={gt`Board (Ctrl+Shift+Y)`}
      onClick={toggleBoard}
    >
      <KanbanIcon />
    </SidebarHeaderIconButton>
  );
}
