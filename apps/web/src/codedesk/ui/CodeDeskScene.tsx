import { T, useGT } from "gt-react";

import { Empty, EmptyDescription, EmptyHeader } from "../../components/ui/empty";
import { WorkspacePageHeader } from "../../components/WorkspacePageHeader";
import { isElectron } from "../../env";

export function CodeDeskScene() {
  const gt = useGT();
  return (
    <section
      aria-label={gt`CodeDesk scene`}
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-background"
    >
      {/* The desktop window only moves where CSS opts in, so keep a titlebar strip. */}
      {isElectron ? <WorkspacePageHeader electron /> : null}
      <Empty className="flex-1">
        <EmptyHeader>
          <EmptyDescription>
            <T>CodeDesk scene, coming soon.</T>
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </section>
  );
}
