import * as Schema from "effect/Schema";
import { msg } from "gt-react";
import { useSyncExternalStore } from "react";

import {
  readLocalStorageValue,
  subscribeLocalStorageKey,
  writeLocalStorageValue,
} from "../hooks/useLocalStorage";

export const FORK_EXTENSIONS = [
  {
    id: "hide-image-chip",
    name: msg("Hide image chip"),
    description: msg(
      "Hide the image attachment chip in messages and the composer. The thumbnail stays.",
    ),
  },
  {
    id: "sidebar-sort",
    name: msg("Sidebar project order"),
    description: msg("List projects with active threads first, then A to Z."),
  },
  {
    id: "confirm-stop",
    name: msg("Confirm before stopping"),
    description: msg("Ask for confirmation before stopping all background work."),
  },
  {
    id: "usage-spent",
    name: msg("Usage as percent used"),
    description: msg("Show usage limits as the percent used instead of the percent left."),
  },
  {
    id: "cache-timer",
    name: msg("Prompt cache timer"),
    description: msg(
      "Show the Claude prompt cache countdown above the composer, and a dot on sidebar threads whose cache expired.",
    ),
  },
  {
    id: "upstream-updates",
    name: msg("Upstream release notice"),
    description: msg(
      "Tell me when T3 Code publishes a newer stable release, with a button that starts the fork update.",
    ),
  },
  {
    id: "open-folder",
    name: msg("Open folder"),
    description: msg(
      "Add buttons that open a project's folder, or its thread's worktree, in the file manager.",
    ),
  },
  {
    id: "home-widgets",
    name: msg("Home widgets"),
    description: msg(
      "Show a dashboard under the home composer: running agents, threads that need you, recent threads, activity and cost.",
    ),
  },
  {
    id: "kanban",
    name: msg("Board"),
    description: msg(
      "A full-window board of your threads in columns: needs you, working, in review, ready, failed. Opens with Ctrl+Shift+Y or the button beside the sidebar's project filter.",
    ),
  },
  {
    id: "forge",
    name: msg("Forge"),
    description: msg(
      "A pixel-art dwarf forge above the composer, or behind the whole chat: one dwarf hammers for each working agent of the open thread, or of every thread on the Board.",
    ),
  },
] as const;

export type ForkExtensionId = (typeof FORK_EXTENSIONS)[number]["id"];

const STORAGE_KEY = "t3code:fork-extensions:v1";

const ForkExtensionsState = Schema.Struct({
  enabled: Schema.Record(Schema.String, Schema.Boolean),
  config: Schema.Record(Schema.String, Schema.Unknown),
});
type ForkExtensionsState = typeof ForkExtensionsState.Type;

const DEFAULT_STATE: ForkExtensionsState = { enabled: {}, config: {} };

let snapshot: ForkExtensionsState | null = null;
let watching = false;

function subscribe(onChange: () => void) {
  return subscribeLocalStorageKey(STORAGE_KEY, () => {
    snapshot = null;
    onChange();
  });
}

// Parsed once per change so hot paths such as the sidebar sort stay cheap.
function readState() {
  if (!watching && typeof window !== "undefined") {
    watching = true;
    subscribe(() => undefined);
  }
  snapshot ??= readLocalStorageValue(STORAGE_KEY, DEFAULT_STATE, ForkExtensionsState);
  return snapshot;
}

export function isForkExtensionEnabled(id: ForkExtensionId) {
  return readState().enabled[id] ?? true;
}

export function setForkExtensionEnabled(id: ForkExtensionId, enabled: boolean) {
  writeLocalStorageValue(
    STORAGE_KEY,
    (state) => ({ ...state, enabled: { ...state.enabled, [id]: enabled } }),
    DEFAULT_STATE,
    ForkExtensionsState,
  );
}

export function useForkExtensionEnabled(id: ForkExtensionId) {
  const read = () => isForkExtensionEnabled(id);
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * An extension's options, validated against its schema; anything stored that no longer
 * matches (an older shape, a hand edit) reads as `fallback`.
 */
export function useForkExtensionConfig<S extends Schema.Top>(
  id: ForkExtensionId,
  schema: S,
  fallback: S["Type"],
): S["Type"] {
  const read = () => readState().config[id];
  const stored = useSyncExternalStore(subscribe, read, read);
  return Schema.is(schema)(stored) ? stored : fallback;
}

export function setForkExtensionConfig(id: ForkExtensionId, config: unknown) {
  writeLocalStorageValue(
    STORAGE_KEY,
    (state) => ({ ...state, config: { ...state.config, [id]: config } }),
    DEFAULT_STATE,
    ForkExtensionsState,
  );
}

const UpstreamUpdatesConfig = Schema.Struct({
  environmentId: Schema.optionalKey(Schema.String),
  projectId: Schema.optionalKey(Schema.String),
  autoStart: Schema.optionalKey(Schema.Boolean),
  /** The release this client already started the update for, so it never starts it twice. */
  startedTag: Schema.optionalKey(Schema.String),
});
type UpstreamUpdatesConfig = typeof UpstreamUpdatesConfig.Type;
const isUpstreamUpdatesConfig = Schema.is(UpstreamUpdatesConfig);

/** The project whose thread runs the fork update; a project id is only unique per environment. */
export function useUpstreamUpdatesConfig(): UpstreamUpdatesConfig {
  return useForkExtensionConfig("upstream-updates", UpstreamUpdatesConfig, {});
}

// Reads the stored config at write time, so a patch never drops the other options.
function patchUpstreamUpdatesConfig(
  patch: (config: UpstreamUpdatesConfig) => UpstreamUpdatesConfig | null,
) {
  writeLocalStorageValue(
    STORAGE_KEY,
    (state) => {
      const stored = state.config["upstream-updates"];
      const next = patch(isUpstreamUpdatesConfig(stored) ? stored : {});
      return next === null
        ? state
        : { ...state, config: { ...state.config, "upstream-updates": next } };
    },
    DEFAULT_STATE,
    ForkExtensionsState,
  );
}

export function setUpstreamUpdatesConfig(patch: UpstreamUpdatesConfig) {
  patchUpstreamUpdatesConfig((config) => ({ ...config, ...patch }));
}

/** True once per tag and client: the caller that gets it starts the update. */
export function claimUpstreamAutoStart(tag: string): boolean {
  let claimed = false;
  patchUpstreamUpdatesConfig((config) => {
    if (config.startedTag === tag) return null;
    claimed = true;
    return { ...config, startedTag: tag };
  });
  return claimed;
}
