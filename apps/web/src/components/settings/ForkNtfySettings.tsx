import { useAtomValue } from "@effect/atom-react";
import type {
  ForkNtfySettings as ForkNtfySettingsValue,
  ForkNtfyTestResult,
} from "@t3tools/contracts";
import { useState } from "react";
import { msg, T, useGT, useMessages } from "gt-react";
import type { MessageResolver } from "../../i18n/messages";

import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Switch } from "../ui/switch";
import { useSettingsScope } from "./SettingsScopeContext";
import { useScopedSettings } from "./useScopedSettings";
import { SettingsSection } from "./settingsLayout";
import { SettingsScopeNotice } from "./SettingsScopeNotice";

type Draft = Partial<ForkNtfySettingsValue>;

function testResultLabel(result: ForkNtfyTestResult, enabled: boolean, resolve: MessageResolver) {
  switch (result._tag) {
    case "Sent":
      // The test ignores the switch, so a success alone would hide that thread alerts are off.
      return enabled
        ? resolve(msg("Test notification sent."))
        : resolve(
            msg("Test sent, but notifications are off. Turn on Send notifications and save."),
          );
    case "NotConfigured":
      return resolve(msg("Save a server URL and a topic first."));
    case "Rejected":
      return resolve(msg`The ntfy server refused it · HTTP ${{ status: result.status }}`);
    case "Unreachable":
      return result.timedOut
        ? resolve(msg("The ntfy server did not answer in time."))
        : resolve(msg("The ntfy server is unreachable."));
  }
}

/** Fork: phone notifications through a self-hosted ntfy server, one environment at a time. */
export function ForkNtfySettings() {
  const gt = useGT();
  const { environment, scope } = useSettingsScope();
  if (scope.kind !== "environment" || !environment) {
    return (
      <SettingsSection title={gt`Phone notifications (ntfy)`} id="fork-ntfy">
        <SettingsScopeNotice target="environment">
          {gt`Choose one environment to configure its phone notifications.`}
        </SettingsScopeNotice>
      </SettingsSection>
    );
  }
  if (environment.serverConfig?.environment.capabilities.forkNtfy !== true) return null;
  return <ForkNtfyForm key={environment.environmentId} />;
}

function ForkNtfyForm() {
  const gt = useGT();
  const messages = useMessages();
  const { environment } = useSettingsScope();
  const saved = useScopedSettings((settings) => settings.forkNtfy);
  const [draft, setDraft] = useState<Draft>({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const environmentId = environment?.environmentId ?? null;
  const canEdit = useAtomValue(serverEnvironment.testForkNtfy.permissionAtom(environmentId));
  const updateSettings = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: true });
  const testForkNtfy = useAtomCommand(serverEnvironment.testForkNtfy);

  const values = { ...saved, ...draft };
  const changes = Object.fromEntries(
    Object.entries(draft).filter(([key, value]) => saved[key as keyof Draft] !== value),
  ) as Draft;
  const changed = Object.keys(changes).length > 0;
  const tokenSaved = saved.token !== "" && draft.token === undefined;
  const busy = saving || testing || !canEdit;

  const edit = (patch: Draft) => {
    setDraft((previous) => ({ ...previous, ...patch }));
    setStatus(null);
  };

  const sendTest = async () => {
    if (!environmentId) return;
    setTesting(true);
    setStatus(null);
    const response = await testForkNtfy({ environmentId, input: {} });
    setTesting(false);
    if (response._tag === "Success")
      setStatus(testResultLabel(response.value, saved.enabled, messages));
  };

  return (
    <SettingsSection title={gt`Phone notifications (ntfy)`} id="fork-ntfy">
      <form
        className="grid gap-4 px-4 py-4 sm:px-5"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!environmentId || saving || !changed) return;
          setSaving(true);
          setStatus(null);
          const result = await updateSettings({
            environmentId,
            input: { patch: { forkNtfy: changes } },
          });
          setSaving(false);
          if (result._tag === "Success") {
            setDraft({});
            setStatus(gt`Saved.`);
          }
        }}
      >
        <p className="text-xs text-muted-foreground">
          <T>
            Post to a self-hosted ntfy server when a thread needs you or finishes. Tapping the
            notification opens the thread in the Android app.
          </T>
        </p>
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="fork-ntfy-enabled">
            <T>Send notifications</T>
          </Label>
          <Switch
            id="fork-ntfy-enabled"
            checked={values.enabled}
            disabled={busy}
            onCheckedChange={(checked) => edit({ enabled: Boolean(checked) })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="fork-ntfy-server-url">
            <T>Server URL</T>
          </Label>
          <Input
            id="fork-ntfy-server-url"
            size="sm"
            type="url"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="http://ntfy.tailnet.ts.net"
            value={values.serverUrl}
            disabled={busy}
            onChange={(event) => edit({ serverUrl: event.target.value.trim() })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="fork-ntfy-topic">
            <T>Topic</T>
          </Label>
          <Input
            id="fork-ntfy-topic"
            size="sm"
            autoCapitalize="none"
            spellCheck={false}
            value={values.topic}
            disabled={busy}
            onChange={(event) => edit({ topic: event.target.value.trim() })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="fork-ntfy-token">
            <T>Access token</T>
          </Label>
          <div className="flex gap-2">
            <Input
              id="fork-ntfy-token"
              size="sm"
              type="password"
              autoComplete="off"
              placeholder={tokenSaved ? gt`Saved` : gt`Optional`}
              value={draft.token ?? ""}
              disabled={busy}
              onChange={(event) => {
                const token = event.target.value.trim();
                // Emptying the field keeps the saved token; only Remove clears it.
                if (token !== "") return edit({ token });
                setDraft(({ token: _token, ...rest }) => rest);
              }}
            />
            {tokenSaved && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => edit({ token: "" })}
              >
                <T>Remove</T>
              </Button>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3">
          <p role="status" className="text-xs text-muted-foreground">
            {status}
          </p>
          <div className="flex shrink-0 gap-2">
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={changed || busy}
              title={changed ? gt`Save your changes before sending a test.` : undefined}
              onClick={() => void sendTest()}
            >
              {testing ? gt`Sending…` : gt`Send test notification`}
            </Button>
            <Button type="submit" size="xs" disabled={!changed || busy}>
              {saving ? gt`Saving…` : gt`Save`}
            </Button>
          </div>
        </div>
      </form>
    </SettingsSection>
  );
}
