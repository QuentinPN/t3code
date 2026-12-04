import { useAtomValue } from "@effect/atom-react";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import {
  CoffeeIcon,
  CommandIcon,
  KanbanIcon,
  MapIcon,
  SettingsIcon,
  UsersIcon,
} from "lucide-react";

import { openCommandPalette } from "../../../commandPaletteBus";
import { Kbd } from "../../../components/ui/kbd";
import { Toggle, ToggleGroup } from "../../../components/ui/toggle-group";
import { useForkExtensionEnabled } from "../../../fork/extensions";
import { BoardUsageRings } from "../../../fork/kanban/BoardUsageRings";
import { boardShortcutLabel } from "../../../fork/kanban/boardShortcut";
import { toggleBoard, useBoardOpen } from "../../../fork/kanban/boardStore";
import { shortcutLabelForCommand } from "../../../keybindings";
import { primaryServerKeybindingsAtom } from "../../../state/server";
import { LOUNGE_KEY } from "../../model/office";
import { TEAM_EDITOR_LOCATION } from "../team/teamEditor";
import { CodeDeskRadio } from "./CodeDeskRadio";
import { ToolbarButton, ToolbarPill, ToolbarToggle } from "./ToolbarParts";
import { ToolbarUpdates } from "./ToolbarUpdates";

/** The scene's quick access: where to look, the radio, and the way to the rest of the app. */
export function CodeDeskToolbar({
  zoomedKey,
  onZoom,
  pinnedOnly,
  onPinnedOnlyChange,
  now,
}: {
  /** The room shown, or null in the overview. */
  readonly zoomedKey: string | null;
  readonly onZoom: (roomKey: string | null) => void;
  readonly pinnedOnly: boolean;
  readonly onPinnedOnlyChange: (pinnedOnly: boolean) => void;
  readonly now: number;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const boardShown = useForkExtensionEnabled("kanban");
  const boardOpen = useBoardOpen();
  const paletteShortcut = shortcutLabelForCommand(keybindings, "commandPalette.toggle");
  const boardShortcut = boardShortcutLabel(keybindings);

  return (
    <div className="@container pointer-events-none flex w-full flex-wrap items-center gap-2">
      <ToolbarPill>
        <ToggleGroup
          aria-label={gt`View`}
          value={zoomedKey === null ? ["global"] : zoomedKey === LOUNGE_KEY ? ["lounge"] : []}
          onValueChange={(value) => {
            if (value[0] === "global") onZoom(null);
            else if (value[0] === "lounge") onZoom(LOUNGE_KEY);
          }}
        >
          <ToolbarToggle value="global" label={gt`Global view`}>
            <MapIcon />
          </ToolbarToggle>
          <ToolbarToggle value="lounge" label={gt`Break room`}>
            <CoffeeIcon />
          </ToolbarToggle>
        </ToggleGroup>
        {boardShown ? (
          <ToolbarToggle
            size="sm"
            label={gt`Board`}
            tooltip={boardShortcut ? gt`Board (${{ shortcut: boardShortcut }})` : gt`Board`}
            pressed={boardOpen}
            onPressedChange={toggleBoard}
          >
            <KanbanIcon />
          </ToolbarToggle>
        ) : null}
      </ToolbarPill>
      {zoomedKey === null ? (
        <ToolbarPill>
          <ToggleGroup
            aria-label={gt`Rooms shown`}
            value={[pinnedOnly ? "pinned" : "all"]}
            onValueChange={(value) => {
              if (value[0] === "all" || value[0] === "pinned") {
                onPinnedOnlyChange(value[0] === "pinned");
              }
            }}
          >
            <Toggle value="all">{gt`All rooms`}</Toggle>
            <Toggle value="pinned">{gt`Pinned rooms`}</Toggle>
          </ToggleGroup>
        </ToolbarPill>
      ) : null}
      <CodeDeskRadio />
      <ToolbarPill aria-label={gt`Shortcuts`} className="ms-auto">
        <ToolbarButton label={gt`Team`} onClick={() => void navigate(TEAM_EDITOR_LOCATION)}>
          <UsersIcon />
        </ToolbarButton>
        <ToolbarUpdates />
        <BoardUsageRings now={now} compact />
        <ToolbarButton
          label={gt`Command palette`}
          tooltip={
            paletteShortcut
              ? gt`Command palette (${{ shortcut: paletteShortcut }})`
              : gt`Command palette`
          }
          size="xs"
          onClick={() => openCommandPalette()}
        >
          <CommandIcon />
          {paletteShortcut ? <Kbd className="@max-xl:hidden">{paletteShortcut}</Kbd> : null}
        </ToolbarButton>
        <ToolbarButton label={gt`Settings`} onClick={() => void navigate({ to: "/settings" })}>
          <SettingsIcon />
        </ToolbarButton>
      </ToolbarPill>
    </div>
  );
}
