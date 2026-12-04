import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { Outlet, useMatches, useNavigate, useRouteContext } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { XIcon } from "lucide-react";
import { type CSSProperties, type ReactNode, useState } from "react";

import { RightPanelResizeHandle } from "../../components/preview/RightPanelResizeHandle";
import { ThreadRouteView } from "../../components/ThreadRouteView";
import { Button } from "../../components/ui/button";
import { SidebarInset } from "../../components/ui/sidebar";
import { isElectron } from "../../env";
import { RESIZABLE_WIDTH_PROPERTY, useResizableWidth } from "../../hooks/useResizableWidth";
import { observeResize } from "../../lib/observeResize";
import { cn } from "../../lib/utils";
import { useEnvironments } from "../../state/environments";
import type { ThreadRouteTarget } from "../../threadRoutes";
import { useThreadDisplay } from "../data/deviceStore";
import type { Size } from "../model/threadWindow";
import { CodeDeskScene } from "./CodeDeskScene";
import { CodeDeskThreadWindow } from "./CodeDeskThreadWindow";

const PANEL_DEFAULT_WIDTH = 720;
const PANEL_MIN_WIDTH = 420;
const PANEL_MAX_WIDTH = 1600;
const SCENE_MIN_WIDTH = 320;

/**
 * The scene fills the inset; the shown thread opens beside it. Pages other than the index,
 * a thread, or a modal over them (pull requests, issues, workflows) render as in Classic.
 */
export function CodeDeskLayout({
  shownTarget,
  modalOpen,
}: {
  shownTarget: ThreadRouteTarget | null;
  modalOpen: boolean;
}) {
  // Read matches, not location, so this agrees with the params shownTarget comes from.
  const onIndex = useMatches({
    select: (matches) => matches.some((match) => match.routeId === "/_chat/"),
  });
  const hostedStatic = useRouteContext({
    from: "/_chat",
    select: (context) => context.authGateState.status === "hosted-static",
  });
  const { environments, isReady } = useEnvironments();
  const [threadDisplay] = useThreadDisplay();
  // The hosted app's index is where a user with no environment connects one.
  const indexIsConnectPage = hostedStatic && (!isReady || environments.length === 0);
  if (shownTarget === null && !modalOpen && (!onIndex || indexIsConnectPage)) return <Outlet />;
  const scene = (
    <CodeDeskScene
      selectedThreadKey={
        shownTarget?.kind === "server" ? scopedThreadKey(shownTarget.threadRef) : null
      }
    />
  );
  return (
    <SidebarInset className="h-dvh min-h-0 flex-row overflow-hidden overscroll-y-none">
      {threadDisplay === "window" ? (
        <CodeDeskWindowStage target={shownTarget} background={modalOpen}>
          {scene}
        </CodeDeskWindowStage>
      ) : (
        <>
          {scene}
          {shownTarget ? <CodeDeskThreadPanel target={shownTarget} background={modalOpen} /> : null}
        </>
      )}
    </SidebarInset>
  );
}

/** The scene with the shown thread's window floating over it. */
function CodeDeskWindowStage({
  target,
  background,
  children,
}: {
  target: ThreadRouteTarget | null;
  background: boolean;
  children: ReactNode;
}) {
  const [scene, setScene] = useState<Size | null>(null);
  return (
    <div
      ref={(stage) => {
        if (!stage) return;
        const measure = () => {
          const width = stage.clientWidth;
          const height = stage.clientHeight;
          setScene((last) =>
            last?.width === width && last.height === height ? last : { width, height },
          );
        };
        measure();
        return observeResize(stage, measure);
      }}
      className="relative flex min-h-0 min-w-0 flex-1"
    >
      {children}
      {target && scene ? (
        <CodeDeskThreadWindow target={target} background={background} scene={scene} />
      ) : null}
    </div>
  );
}

function CodeDeskThreadPanel({
  target,
  background,
}: {
  target: ThreadRouteTarget;
  background: boolean;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const [maxWidth, setMaxWidth] = useState(PANEL_MAX_WIDTH);
  const { width, setWidth, handlers } = useResizableWidth({
    storageKey: "t3code.codedeskThreadPanelWidth",
    defaultWidth: PANEL_DEFAULT_WIDTH,
    minWidth: PANEL_MIN_WIDTH,
    maxWidth,
    edge: "left",
  });

  return (
    <aside
      ref={(host) => {
        const row = host?.parentElement;
        if (!row) return;
        const measure = () =>
          setMaxWidth(
            Math.max(PANEL_MIN_WIDTH, Math.min(PANEL_MAX_WIDTH, row.clientWidth - SCENE_MIN_WIDTH)),
          );
        measure();
        return observeResize(row, measure);
      }}
      aria-label={gt`Thread`}
      className="relative flex min-h-0 min-w-0 shrink-0 flex-col border-l border-border/60 bg-background"
      style={
        {
          [RESIZABLE_WIDTH_PROPERTY]: `${width}px`,
          width: `var(${RESIZABLE_WIDTH_PROPERTY})`,
        } as CSSProperties
      }
    >
      <RightPanelResizeHandle
        handlers={handlers}
        label={gt`Resize thread panel`}
        tabIndex={0}
        aria-valuenow={width}
        aria-valuemin={PANEL_MIN_WIDTH}
        aria-valuemax={maxWidth}
        onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey) return;
          const nextWidth = {
            ArrowLeft: width + 16,
            ArrowRight: width - 16,
            Home: PANEL_MIN_WIDTH,
            End: maxWidth,
          }[event.key];
          if (nextWidth === undefined) return;
          event.preventDefault();
          event.stopPropagation();
          setWidth(nextWidth);
        }}
      />
      <div
        className={cn(
          "flex h-9 shrink-0 items-center justify-start border-b border-border/60 px-2",
          isElectron && "drag-region",
        )}
      >
        {/* The thread's panel controls are fixed to the window's top-right corner, so close sits left. */}
        <Button
          size="icon-xs"
          variant="ghost"
          className="[-webkit-app-region:no-drag]"
          aria-label={gt`Close thread`}
          onClick={() => void navigate({ to: "/" })}
        >
          <XIcon />
        </Button>
      </div>
      {/* ThreadRouteView sizes itself to the viewport; inside the panel it fills what is left. */}
      <div className="flex min-h-0 flex-1 *:data-[slot=sidebar-inset]:h-full">
        <ThreadRouteView target={target} background={background} />
      </div>
    </aside>
  );
}
