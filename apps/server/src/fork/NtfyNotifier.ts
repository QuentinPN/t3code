import type {
  EnvironmentId,
  ForkNtfySettings,
  ForkNtfyTestResult,
  ServerSettingsError,
  ThreadId,
} from "@t3tools/contracts";
import type { RelayAgentActivityState } from "@t3tools/contracts/relay";
import { isAttentionPhase, phaseChangeAlerts } from "@t3tools/shared/agentActivityAlerts";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";

import * as ServerSettings from "../serverSettings.ts";

const PUBLISH_TIMEOUT = "10 seconds";
const PRIORITY_DEFAULT = 3;
const PRIORITY_HIGH = 4;

interface NtfyMessage {
  readonly title: string;
  readonly message: string;
  readonly priority: number;
  readonly tags: ReadonlyArray<string>;
  readonly click?: string;
}

/** Opens the thread in the fork's Android app. */
function forkThreadDeepLink(environmentId: EnvironmentId, threadId: ThreadId): string {
  return `t3fork://threads/${encodeURIComponent(environmentId)}/${encodeURIComponent(threadId)}`;
}

function tagsForPhase(phase: RelayAgentActivityState["phase"]): ReadonlyArray<string> {
  switch (phase) {
    case "waiting_for_approval":
    case "waiting_for_input":
      return ["warning"];
    case "completed":
      return ["white_check_mark"];
    case "failed":
      return ["x"];
    default:
      return [];
  }
}

export function ntfyMessageForActivity(state: RelayAgentActivityState): NtfyMessage {
  const summary = `${state.headline}: ${state.projectTitle}`;
  return {
    title: state.threadTitle,
    message: state.detail === undefined ? summary : `${summary}\n${state.detail}`,
    priority: isAttentionPhase(state.phase) ? PRIORITY_HIGH : PRIORITY_DEFAULT,
    tags: tagsForPhase(state.phase),
    click: forkThreadDeepLink(state.environmentId, state.threadId),
  };
}

/** ntfy's JSON publish: headers must be ASCII, so titles with accents or emoji travel in the body. */
export function ntfyPublishRequest(settings: ForkNtfySettings, message: NtfyMessage) {
  return {
    url: `${settings.serverUrl.replace(/\/+$/, "")}/`,
    headers: settings.token === "" ? {} : { authorization: `Bearer ${settings.token}` },
    body: { topic: settings.topic, ...message },
  };
}

const configured = (settings: ForkNtfySettings) =>
  settings.serverUrl !== "" && settings.topic !== "";

export class NtfyNotifier extends Context.Service<
  NtfyNotifier,
  {
    /** Enabled and complete enough to publish. */
    readonly enabled: Effect.Effect<boolean>;
    /** Sends a notification when the thread newly needs the user or newly finished. */
    readonly notifyActivity: (
      threadId: ThreadId,
      state: RelayAgentActivityState | null,
    ) => Effect.Effect<void>;
    readonly sendTest: () => Effect.Effect<ForkNtfyTestResult, ServerSettingsError>;
  }
>()("t3/fork/NtfyNotifier") {}

const make = Effect.gen(function* () {
  const settings = yield* ServerSettings.ServerSettingsService;
  const httpClient = HttpClient.withScope(yield* HttpClient.HttpClient);
  const lastPhaseByThread = new Map<ThreadId, string>();
  const observedSinceMs = yield* Clock.currentTimeMillis;

  const readSettings = settings.getSettings.pipe(Effect.map((value) => value.forkNtfy));
  const readEnabledSettings = readSettings.pipe(
    Effect.map((value) => (value.enabled && configured(value) ? value : null)),
    Effect.orElseSucceed(() => null),
  );

  // Tracing stays off so the topic and token never land in spans.
  const publish = (config: ForkNtfySettings, message: NtfyMessage) => {
    const { url, headers, body } = ntfyPublishRequest(config, message);
    return HttpClientRequest.post(url).pipe(
      HttpClientRequest.setHeaders(headers),
      HttpClientRequest.bodyJson(body),
      Effect.flatMap((request) => httpClient.execute(request)),
      Effect.map(({ status }) => status),
      Effect.scoped,
      Effect.withTracerEnabled(false),
      Effect.timeoutOption(PUBLISH_TIMEOUT),
      Effect.option,
    );
  };

  const notifyActivity = Effect.fn("NtfyNotifier.notifyActivity")(function* (
    threadId: ThreadId,
    state: RelayAgentActivityState | null,
  ) {
    const previousPhase = lastPhaseByThread.get(threadId);
    if (state === null) {
      lastPhaseByThread.delete(threadId);
      return;
    }
    lastPhaseByThread.set(threadId, state.phase);
    const nowMs = yield* Clock.currentTimeMillis;
    if (
      !phaseChangeAlerts({
        previousPhase,
        phase: state.phase,
        updatedAt: state.updatedAt,
        nowMs,
        observedSinceMs,
      })
    ) {
      return;
    }
    const config = yield* readEnabledSettings;
    if (config === null) return;
    const status = yield* publish(config, ntfyMessageForActivity(state));
    const outcome = Option.flatten(status);
    if (Option.isNone(outcome) || outcome.value < 200 || outcome.value >= 300) {
      yield* Effect.logWarning("ntfy notification failed", {
        threadId,
        phase: state.phase,
        status: Option.getOrNull(outcome),
        timedOut: Option.isNone(status),
      });
    }
  });

  const sendTest = Effect.fn("NtfyNotifier.sendTest")(function* () {
    const config = yield* readSettings;
    if (!configured(config)) return { _tag: "NotConfigured" } as const;
    const status = yield* publish(config, {
      title: "T3 Code",
      message: "Test notification",
      priority: PRIORITY_DEFAULT,
      tags: ["bell"],
    });
    if (Option.isNone(status)) return { _tag: "Unreachable", timedOut: true } as const;
    if (Option.isNone(status.value)) return { _tag: "Unreachable", timedOut: false } as const;
    const code = status.value.value;
    if (code < 200 || code >= 300) return { _tag: "Rejected", status: code } as const;
    return { _tag: "Sent" } as const;
  });

  return NtfyNotifier.of({
    enabled: readEnabledSettings.pipe(Effect.map((config) => config !== null)),
    notifyActivity,
    sendTest,
  });
});

export const layer = Layer.effect(NtfyNotifier, make);
