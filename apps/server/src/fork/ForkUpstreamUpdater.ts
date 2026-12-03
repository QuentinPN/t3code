import {
  CommandId,
  DEFAULT_MODEL_BY_PROVIDER,
  DEFAULT_PROVIDER_INTERACTION_MODE,
  DEFAULT_RUNTIME_MODE,
  type ForkUpstreamUpdateSettings,
  MessageId,
  ProjectId,
  ProviderDriverKind,
  ProviderInstanceId,
} from "@t3tools/contracts";
import {
  FORK_UPDATE_PROMPT,
  isNewerStableRelease,
  parseLatestReleaseTag,
  UPSTREAM_LATEST_RELEASE_URL,
} from "@t3tools/shared/forkUpstreamRelease";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schedule from "effect/Schedule";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";

import packageJson from "../../package.json" with { type: "json" };
import * as ThreadLaunchService from "../orchestration-v2/ThreadLaunchService.ts";
import * as ProjectService from "../project/ProjectService.ts";
import { forkParked } from "../serverActivation.ts";
import * as ServerSettings from "../serverSettings.ts";

const FIRST_CHECK_DELAY = "1 minute";
const CHECK_INTERVAL = "1 hour";
const FETCH_TIMEOUT = "15 seconds";
// The update procedure is a Claude Code skill, so a project without a default model runs it on Claude.
const FALLBACK_MODEL_SELECTION = {
  instanceId: ProviderInstanceId.make("claudeAgent"),
  model: DEFAULT_MODEL_BY_PROVIDER[ProviderDriverKind.make("claudeAgent")] ?? "claude-opus-5-5",
};

/** The release to start the fork update for, or null when there is none. */
export function tagToLaunch(input: {
  readonly settings: ForkUpstreamUpdateSettings;
  readonly serverVersion: string;
  readonly latestTag: string | null;
}): string | null {
  const { settings, serverVersion, latestTag } = input;
  return settings.autoStart &&
    settings.projectId !== "" &&
    latestTag !== null &&
    latestTag !== settings.startedTag &&
    isNewerStableRelease(serverVersion, latestTag)
    ? latestTag
    : null;
}

/** Starts the fork update in the chosen project once per upstream release, with every app closed. */
export const layer = Layer.effectDiscard(
  Effect.gen(function* () {
    const serverSettings = yield* ServerSettings.ServerSettingsService;
    const projects = yield* ProjectService.ProjectService;
    const threadLaunch = yield* ThreadLaunchService.ThreadLaunchService;
    const httpClient = HttpClient.withScope(yield* HttpClient.HttpClient);

    const fetchLatestTag = HttpClientRequest.get(UPSTREAM_LATEST_RELEASE_URL).pipe(
      HttpClientRequest.setHeaders({
        accept: "application/vnd.github+json",
        "user-agent": "t3code-fork",
      }),
      (request) => httpClient.execute(request),
      Effect.flatMap((response) =>
        response.status === 200 ? response.json : Effect.succeed(null),
      ),
      Effect.map(parseLatestReleaseTag),
      Effect.scoped,
      Effect.timeoutOption(FETCH_TIMEOUT),
      Effect.map(Option.getOrNull),
    );

    const check = Effect.fn("ForkUpstreamUpdater.check")(function* () {
      const settings = yield* serverSettings.getSettings;
      const config = settings.forkUpstreamUpdate;
      if (!config.autoStart || config.projectId === "") return;
      const project = yield* projects.getById(ProjectId.make(config.projectId));
      if (Option.isNone(project)) return;
      const tag = tagToLaunch({
        settings: config,
        serverVersion: packageJson.version,
        latestTag: yield* fetchLatestTag,
      });
      if (tag === null) return;
      const modelSelection =
        resolveProjectSettings(settings, project.value.id, project.value).settings
          .defaultModelSelection ?? FALLBACK_MODEL_SELECTION;
      // Claimed before launching, so a crash or a failed launch never starts the same release twice.
      yield* serverSettings.updateSettings({ forkUpstreamUpdate: { startedTag: tag } });
      // Unique per launch: clearing startedTag to retry must start a new thread, not replay the old command.
      const launchKey = `${tag}:${yield* Clock.currentTimeMillis}`;
      yield* threadLaunch.launch({
        commandId: CommandId.make(`fork-upstream-update:${launchKey}`),
        projectId: project.value.id,
        title: "Update fork",
        titleRenamed: true,
        modelSelection,
        runtimeMode: DEFAULT_RUNTIME_MODE,
        interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
        workspaceStrategy: { type: "root" },
        initialMessage: {
          messageId: MessageId.make(`fork-upstream-update-message:${launchKey}`),
          text: FORK_UPDATE_PROMPT,
          attachments: [],
        },
        createdBy: "system",
        creationSource: "server",
      });
      yield* Effect.logInfo("fork update started", { projectId: project.value.id, tag });
    });

    yield* forkParked(
      check().pipe(
        Effect.catchCause((cause) => Effect.logWarning("fork update check failed", { cause })),
        Effect.repeat(Schedule.spaced(CHECK_INTERVAL)),
        Effect.delay(FIRST_CHECK_DELAY),
      ),
    );
  }),
);
