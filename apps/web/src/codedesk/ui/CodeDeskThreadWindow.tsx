import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";

import { ThreadRouteView } from "../../components/ThreadRouteView";
import type { ThreadRouteTarget } from "../../threadRoutes";
import { useThreadWindowRect } from "../data/deviceStore";
import { type Size, THREAD_WINDOW } from "../model/floatingWindow";
import { CodeDeskFloatingWindow } from "./CodeDeskFloatingWindow";
import { CodeDeskThreadInfo } from "./CodeDeskThreadInfo";

/** The open thread, in a glass window over the scene. */
export function CodeDeskThreadWindow({
  target,
  background,
  scene,
  front,
}: {
  target: ThreadRouteTarget;
  background: boolean;
  scene: Size;
  front: boolean;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const savedRect = useThreadWindowRect();
  const close = () => void navigate({ to: "/" });
  return (
    <CodeDeskFloatingWindow
      role="dialog"
      aria-label={gt`Thread`}
      kind={target.kind === "draft" ? "draft" : "thread"}
      spec={THREAD_WINDOW}
      scene={scene}
      savedRect={savedRect}
      front={front}
      moveLabel={gt`Move thread window`}
      closeLabel={gt`Close thread`}
      // The thread header keeps its panel buttons top-right, so close sits left.
      closeSide="start"
      onClose={close}
      onEscape={close}
    >
      {target.kind === "server" ? <CodeDeskThreadInfo threadRef={target.threadRef} /> : null}
      {/* ThreadRouteView sizes itself to the viewport; inside the window it fills what is left. */}
      <div className="flex min-h-0 flex-1 *:data-[slot=sidebar-inset]:h-full">
        <ThreadRouteView target={target} background={background} />
      </div>
    </CodeDeskFloatingWindow>
  );
}
