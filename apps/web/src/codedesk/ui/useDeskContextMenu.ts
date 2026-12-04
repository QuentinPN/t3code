import { useAtomValue } from "@effect/atom-react";
import type { ContextMenuItem, ContextMenuSource, KeybindingCommand } from "@t3tools/contracts";
import { useGT } from "gt-react";

import { shortcutLabelForCommand } from "../../keybindings";
import { readLocalApi } from "../../localApi";
import { primaryServerKeybindingsAtom } from "../../state/server";

type DeskAction = "terminal" | "newThread";

/** The menu of the user's own computer at home: a terminal, a new thread, as their shortcuts do. */
export function useDeskContextMenu({
  toggleTerminal,
  newThread,
}: {
  readonly toggleTerminal: () => void;
  readonly newThread: () => void;
}) {
  const gt = useGT();
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const shortcut = (command: KeybindingCommand) => {
    const label = shortcutLabelForCommand(keybindings, command);
    return label ? { detail: label } : {};
  };

  return async (point: { x: number; y: number }, source?: ContextMenuSource): Promise<void> => {
    const items: ContextMenuItem<DeskAction>[] = [
      { id: "terminal", label: gt`Open terminal`, ...shortcut("terminal.toggle") },
      { id: "newThread", label: gt`New thread`, ...shortcut("chat.new") },
    ];
    const picked = await readLocalApi()?.contextMenu.show(items, point, source);
    if (picked === "terminal") toggleTerminal();
    else if (picked === "newThread") newThread();
  };
}
