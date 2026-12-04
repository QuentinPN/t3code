import { PROVIDER_DISPLAY_NAMES } from "@t3tools/contracts";
import { settlePromise } from "@t3tools/client-runtime/state/runtime";
import { useGT } from "gt-react";
import { CircleArrowUpIcon } from "lucide-react";
import { useState } from "react";

import {
  getDesktopUpdateDownloadedVersion,
  resolveDesktopUpdateButtonAction,
} from "../../../components/desktopUpdate.logic";
import { useProviderUpdates } from "../../../components/ProviderUpdatesAction";
import { confirmAndInstallLocalUpdate } from "../../../components/sidebar/SidebarUpdatePill";
import { useDesktopUpdateState } from "../../../state/desktopUpdate";
import { ToolbarButton } from "./ToolbarParts";

/**
 * Shown only while something waits: a downloaded app update, or provider CLIs behind their
 * latest. A click updates the providers while any are behind; once none are, it restarts into
 * the app's update.
 */
export function ToolbarUpdates() {
  const gt = useGT();
  const desktop = useDesktopUpdateState();
  const { machines, updateAll } = useProviderUpdates();
  const [busy, setBusy] = useState(false);
  const restarts = desktop !== null && resolveDesktopUpdateButtonAction(desktop) === "install";
  if (!restarts && machines.length === 0) return null;

  const version = restarts ? getDesktopUpdateDownloadedVersion(desktop) : null;
  const lines = machines.flatMap(({ environmentId, label, candidates }) =>
    candidates.map((candidate) => {
      const provider = PROVIDER_DISPLAY_NAMES[candidate.driver] ?? candidate.driver;
      const latest = candidate.versionAdvisory.latestVersion;
      const current = candidate.versionAdvisory.currentVersion;
      const text = current
        ? gt`${{ provider }} ${{ latest }} is available (you have ${{ current }}): update`
        : gt`${{ provider }} ${{ latest }} is available: update`;
      return (
        <div key={`${environmentId}:${candidate.instanceId}`}>
          {machines.length > 1 ? <span className="text-muted-foreground">{label} · </span> : null}
          {text}
        </div>
      );
    }),
  );

  const update = async () => {
    setBusy(true);
    if (machines.length > 0) await settlePromise(() => updateAll());
    else if (restarts && window.desktopBridge) {
      await confirmAndInstallLocalUpdate(window.desktopBridge, desktop);
    }
    setBusy(false);
  };

  return (
    <ToolbarButton
      label={gt`Updates`}
      tooltip={
        <>
          {lines}
          {restarts ? (
            <div>
              {version
                ? gt`T3 Code ${{ version }} is ready: restart`
                : gt`A T3 Code update is ready: restart`}
            </div>
          ) : null}
        </>
      }
      disabled={busy}
      onClick={() => void update()}
    >
      <CircleArrowUpIcon />
    </ToolbarButton>
  );
}
