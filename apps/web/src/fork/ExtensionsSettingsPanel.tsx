import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId } from "@t3tools/contracts";
import { useGT, useMessages, type Msg } from "gt-react";
import { Fragment, useState, type ComponentType } from "react";

import { Button } from "../components/ui/button";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Switch } from "../components/ui/switch";
import {
  SettingsPageContainer,
  SettingsRow,
  SettingsSection,
} from "../components/settings/settingsLayout";
import { useProjects } from "../state/entities";
import { readEnvironment, useEnvironment } from "../state/environments";
import { serverEnvironment } from "../state/server";
import { useAtomCommand } from "../state/use-atom-command";
import {
  FORK_EXTENSIONS,
  setForkExtensionEnabled,
  setUpstreamUpdatesConfig,
  useForkExtensionEnabled,
  useUpstreamUpdatesConfig,
  type ForkExtensionId,
} from "./extensions";
import { ForgeOptions } from "./forge/ForgeOptions";
import { HomeWidgetsOptions } from "./homeWidgets/HomeWidgetsOptions";
import { checkUpstreamRelease, useUpstreamRelease } from "./upstreamRelease";

export function ExtensionsSettingsPanel() {
  const gt = useGT();
  return (
    <SettingsPageContainer>
      <SettingsSection id="extensions" title={gt`Extensions`}>
        {FORK_EXTENSIONS.map(({ id, name, description }) => {
          const Options = EXTENSION_OPTIONS[id];
          return (
            <Fragment key={id}>
              <ExtensionRow id={id} name={name} description={description} />
              {Options ? <ExtensionOptions id={id} Options={Options} /> : null}
            </Fragment>
          );
        })}
      </SettingsSection>
    </SettingsPageContainer>
  );
}

/** Options shown under an extension's row while it is on. Add an entry here for a new extension's settings. */
const EXTENSION_OPTIONS: Partial<Record<ForkExtensionId, ComponentType>> = {
  "upstream-updates": UpstreamUpdatesDetails,
  "home-widgets": HomeWidgetsOptions,
  forge: ForgeOptions,
};

function ExtensionOptions({
  id,
  Options,
}: {
  readonly id: ForkExtensionId;
  readonly Options: ComponentType;
}) {
  return useForkExtensionEnabled(id) ? <Options /> : null;
}

function ExtensionRow({
  id,
  name,
  description,
}: {
  readonly id: ForkExtensionId;
  readonly name: string;
  readonly description: string | Msg;
}) {
  const m = useMessages();
  const enabled = useForkExtensionEnabled(id);
  return (
    <SettingsRow
      title={m(name)}
      description={m(description)}
      control={
        <Switch
          checked={enabled}
          onCheckedChange={(checked) => setForkExtensionEnabled(id, Boolean(checked))}
          aria-label={m(name)}
        />
      }
    />
  );
}

function UpstreamUpdatesDetails() {
  const gt = useGT();
  const { checkedAt, tag } = useUpstreamRelease();
  const config = useUpstreamUpdatesConfig();
  const projects = useProjects();
  const [checking, setChecking] = useState(false);
  const updateSettings = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: true });

  const projectKey =
    config.environmentId && config.projectId ? `${config.environmentId}/${config.projectId}` : "";
  const selected = projects.find(
    (project) => `${project.environmentId}/${project.id}` === projectKey,
  );

  return (
    <>
      <SettingsRow
        title={gt`Latest upstream release`}
        status={
          checkedAt === 0
            ? gt`Not checked yet.`
            : gt`${{ tag: tag ?? "unknown" }}, checked ${{ time: new Date(checkedAt).toLocaleString() }}`
        }
        control={
          <Button
            size="sm"
            variant="outline"
            disabled={checking}
            onClick={() => {
              setChecking(true);
              void checkUpstreamRelease({ force: true }).finally(() => setChecking(false));
            }}
          >
            {gt`Check now`}
          </Button>
        }
      />
      <SettingsRow
        title={gt`Project that runs the update`}
        description={gt`The Update fork button starts a thread in this project.`}
        control={
          <Select
            value={projectKey}
            onValueChange={(value) => {
              const next = projects.find(
                (project) => `${project.environmentId}/${project.id}` === value,
              );
              if (!next) return;
              setUpstreamUpdatesConfig({ environmentId: next.environmentId, projectId: next.id });
              if (selected === undefined || !autoStartsIn(selected)) return;
              // Auto-start follows the chosen project, so the previous server stops starting it.
              if (selected.environmentId !== next.environmentId) {
                void updateSettings({
                  environmentId: selected.environmentId,
                  input: { patch: { forkUpstreamUpdate: { autoStart: false } } },
                });
              }
              if (!supportsAutoStart(next.environmentId)) return;
              void updateSettings({
                environmentId: next.environmentId,
                input: { patch: { forkUpstreamUpdate: { autoStart: true, projectId: next.id } } },
              });
            }}
          >
            <SelectTrigger size="sm" className="w-full sm:w-56" aria-label={gt`Update project`}>
              <SelectValue>{selected?.title ?? gt`Choose a project`}</SelectValue>
            </SelectTrigger>
            <SelectPopup align="end" alignItemWithTrigger={false}>
              {projects.map((project) => (
                <SelectItem
                  hideIndicator
                  key={`${project.environmentId}/${project.id}`}
                  value={`${project.environmentId}/${project.id}`}
                >
                  {project.title}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        }
      />
      <AutoStartRow project={selected} />
    </>
  );
}

function supportsAutoStart(environmentId: EnvironmentId) {
  return (
    readEnvironment(environmentId)?.serverConfig?.environment.capabilities.forkUpstreamUpdate ===
    true
  );
}

/** Whether the server hosting the project starts the update in it on its own. */
function autoStartsIn(project: EnvironmentProject) {
  const setting = readEnvironment(project.environmentId)?.serverConfig?.settings.forkUpstreamUpdate;
  return setting?.autoStart === true && setting.projectId === project.id;
}

function AutoStartRow({ project }: { readonly project: EnvironmentProject | undefined }) {
  const gt = useGT();
  const environmentId = project?.environmentId ?? null;
  const serverConfig = useEnvironment(environmentId)?.serverConfig;
  const updateSettings = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: true });
  const canEdit = useAtomValue(
    serverEnvironment.updateSettings.permissionAtom(environmentId, {
      patch: { forkUpstreamUpdate: {} },
    }),
  );
  const supported = serverConfig?.environment.capabilities.forkUpstreamUpdate === true;
  const setting = serverConfig?.settings.forkUpstreamUpdate;
  const checked = setting?.autoStart === true && setting.projectId === project?.id;

  return (
    <SettingsRow
      title={gt`Start the update automatically`}
      description={gt`The server that hosts this project starts the update on its own when a new release comes out, even with every app closed.`}
      status={
        project === undefined
          ? gt`Choose a project first.`
          : supported
            ? undefined
            : gt`The server that hosts this project is too old to do this.`
      }
      control={
        <Switch
          checked={checked}
          disabled={project === undefined || !supported || !canEdit}
          onCheckedChange={(next) => {
            if (project === undefined) return;
            void updateSettings({
              environmentId: project.environmentId,
              input: {
                patch: {
                  forkUpstreamUpdate: next
                    ? { autoStart: true, projectId: project.id }
                    : { autoStart: false },
                },
              },
            });
          }}
          aria-label={gt`Start the update automatically`}
        />
      }
    />
  );
}
