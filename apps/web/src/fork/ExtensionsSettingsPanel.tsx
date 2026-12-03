import { useGT, useMessages } from "gt-react";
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
  readonly description: string;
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
              if (next) {
                setUpstreamUpdatesConfig({ environmentId: next.environmentId, projectId: next.id });
              }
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
      <SettingsRow
        title={gt`Start the update automatically`}
        description={gt`When a new release is detected, start the update in that project without asking. Each client does it once per release.`}
        control={
          <Switch
            checked={config.autoStart ?? true}
            onCheckedChange={(checked) => setUpstreamUpdatesConfig({ autoStart: Boolean(checked) })}
            aria-label={gt`Start the update automatically`}
          />
        }
      />
    </>
  );
}
