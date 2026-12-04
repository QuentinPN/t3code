import { useGT } from "gt-react";

import { hostFloatingSidebar } from "../../components/sidebar/floatingSidebarHost";
import { useSidebar } from "../../components/ui/sidebar";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { useSidebarWindowRect } from "../data/deviceStore";
import { SIDEBAR_WINDOW, type Size } from "../model/floatingWindow";
import { CodeDeskFloatingWindow } from "./CodeDeskFloatingWindow";

/**
 * The thread list, in a glass window over the scene. AppSidebarLayout renders the list into it,
 * so it stays mounted, hidden, while the sidebar is collapsed, as the docked one does.
 */
export function CodeDeskSidebarWindow({ scene, front }: { scene: Size; front: boolean }) {
  const gt = useGT();
  const { open, setOpen } = useSidebar();
  const savedRect = useSidebarWindowRect();
  return (
    <CodeDeskFloatingWindow
      {...workspaceAreaProps("sidebar", 0, gt`Threads`)}
      role="navigation"
      hidden={!open}
      kind="sidebar"
      spec={SIDEBAR_WINDOW}
      scene={scene}
      savedRect={savedRect}
      front={front}
      moveLabel={gt`Move sidebar window`}
      closeLabel={gt`Close sidebar`}
      // The sidebar toggle stays in the page's top-left corner, so close sits right.
      closeSide="end"
      onClose={() => setOpen(false)}
    >
      <div ref={hostFloatingSidebar} className="flex min-h-0 flex-1 flex-col" />
    </CodeDeskFloatingWindow>
  );
}
