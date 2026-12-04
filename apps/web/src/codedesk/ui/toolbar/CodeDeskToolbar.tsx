import { useAtomValue } from "@effect/atom-react";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { CoffeeIcon, KanbanIcon, MapIcon, SearchIcon, SettingsIcon, UsersIcon } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useState } from "react";

import { openCommandPalette } from "../../../commandPaletteBus";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../../../components/ui/input-group";
import { Kbd } from "../../../components/ui/kbd";
import { Toggle, ToggleGroup } from "../../../components/ui/toggle-group";
import { useForkExtensionEnabled } from "../../../fork/extensions";
import { useLimitWindows } from "../../../fork/kanban/BoardUsageRings";
import { boardShortcutLabel } from "../../../fork/kanban/boardShortcut";
import { toggleBoard, useBoardOpen } from "../../../fork/kanban/boardStore";
import { shortcutLabelForCommand } from "../../../keybindings";
import { cn } from "../../../lib/utils";
import { primaryServerKeybindingsAtom } from "../../../state/server";
import { COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS } from "../../../workspaceTitlebar";
import { useToolbarLayout } from "../../data/deviceStore";
import { LOUNGE_KEY } from "../../model/office";
import type { ToolbarBlockId } from "../../model/toolbarLayout";
import { TeamEditorDialog } from "../team/TeamEditorDialog";
import { CodeDeskRadio } from "./CodeDeskRadio";
import { ToolbarBlock } from "./ToolbarBlock";
import { ToolbarButton, ToolbarPill, ToolbarToggle, ToolbarTooltip } from "./ToolbarParts";
import { ToolbarUpdates } from "./ToolbarUpdates";
import { ToolbarUsage } from "./ToolbarUsage";

/**
 * The scene's quick access: where to look, the radio, and the way to the rest of the app. Each
 * block sits in a row at the top until the user moves it somewhere else over the scene.
 */
export function CodeDeskToolbar({
  zoomedKey,
  onZoom,
  pinnedOnly,
  onPinnedOnlyChange,
  now,
  hint,
}: {
  /** The room shown, or null in the overview. */
  readonly zoomedKey: string | null;
  readonly onZoom: (roomKey: string | null) => void;
  readonly pinnedOnly: boolean;
  readonly onPinnedOnlyChange: (pinnedOnly: boolean) => void;
  readonly now: number;
  /** Shown under the row. */
  readonly hint: ReactNode;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const boardShown = useForkExtensionEnabled("kanban");
  const boardOpen = useBoardOpen();
  const layout = useToolbarLayout();
  const windows = useLimitWindows(now);
  const [teamOpen, setTeamOpen] = useState(false);
  const paletteShortcut = shortcutLabelForCommand(keybindings, "commandPalette.toggle");
  const boardShortcut = boardShortcutLabel(keybindings);

  const shown: Record<ToolbarBlockId, boolean> = {
    view: true,
    rooms: zoomedKey === null,
    radio: true,
    search: true,
    usage: windows.length > 0,
    tools: true,
  };
  // The first block of the right-hand group still in the row pushes the group right.
  const pushedRight = (["search", "usage", "tools"] as const).find(
    (id) => shown[id] && layout[id] === undefined,
  );
  // Moving a block writes it last, so the order of the layout is the order blocks stack in.
  const stacked = Object.keys(layout);
  const blockProps = (id: ToolbarBlockId) => ({
    id,
    placement: layout[id],
    layer: stacked.indexOf(id),
    className: id === pushedRight ? "ms-auto" : undefined,
  });

  const searchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openCommandPalette();
    } else if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !event.nativeEvent.isComposing
    ) {
      // A key typed into the field starts the palette's search with it.
      event.preventDefault();
      openCommandPalette({ query: event.key });
    }
  };

  return (
    <div
      className={cn(
        "@container pointer-events-none absolute inset-2 isolate flex flex-wrap content-start items-center gap-2 px-1 pt-1",
        COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS,
      )}
      data-codedesk-toolbar-row=""
    >
      <ToolbarBlock {...blockProps("view")} label={gt`View`}>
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
      </ToolbarBlock>
      {shown.rooms ? (
        <ToolbarBlock {...blockProps("rooms")} label={gt`Rooms shown`}>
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
        </ToolbarBlock>
      ) : null}
      <ToolbarBlock {...blockProps("radio")} label={gt`Radio`}>
        <CodeDeskRadio />
      </ToolbarBlock>
      <ToolbarBlock {...blockProps("search")} label={gt`Search`}>
        <ToolbarPill>
          <ToolbarTooltip
            label={
              paletteShortcut
                ? gt`Command palette (${{ shortcut: paletteShortcut }})`
                : gt`Command palette`
            }
            render={<InputGroup variant="ghost" className="h-8 w-48 @max-xl:w-36" />}
          >
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              size="sm"
              readOnly
              aria-label={gt`Command palette`}
              placeholder={gt`Search…`}
              onClick={() => openCommandPalette()}
              onKeyDown={searchKeyDown}
            />
            {paletteShortcut ? (
              <InputGroupAddon align="inline-end">
                <Kbd>{paletteShortcut}</Kbd>
              </InputGroupAddon>
            ) : null}
          </ToolbarTooltip>
        </ToolbarPill>
      </ToolbarBlock>
      {shown.usage ? (
        <ToolbarBlock {...blockProps("usage")} label={gt`Usage`}>
          <ToolbarUsage windows={windows} />
        </ToolbarBlock>
      ) : null}
      <ToolbarBlock {...blockProps("tools")} label={gt`Shortcuts`}>
        <ToolbarPill aria-label={gt`Shortcuts`}>
          <ToolbarButton label={gt`Team`} onClick={() => setTeamOpen(true)}>
            <UsersIcon />
          </ToolbarButton>
          <ToolbarUpdates />
          <ToolbarButton label={gt`Settings`} onClick={() => void navigate({ to: "/settings" })}>
            <SettingsIcon />
          </ToolbarButton>
        </ToolbarPill>
      </ToolbarBlock>
      {hint ? <div className="basis-full">{hint}</div> : null}
      <TeamEditorDialog request={teamOpen ? null : undefined} onClose={() => setTeamOpen(false)} />
    </div>
  );
}
