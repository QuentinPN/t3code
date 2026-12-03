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

const UpstreamUpdatesConfig = Schema.Struct({
  environmentId: Schema.optionalKey(Schema.String),
  projectId: Schema.optionalKey(Schema.String),
});
type UpstreamUpdatesConfig = typeof UpstreamUpdatesConfig.Type;

const isUpstreamUpdatesConfig = Schema.is(UpstreamUpdatesConfig);

/** The project whose thread runs the fork update; a project id is only unique per environment. */
export function useUpstreamUpdatesConfig(): UpstreamUpdatesConfig {
  const read = () => readState().config["upstream-updates"];
  const stored = useSyncExternalStore(subscribe, read, read);
  return isUpstreamUpdatesConfig(stored) ? stored : {};
}

export function setUpstreamUpdatesConfig(config: UpstreamUpdatesConfig) {
  writeLocalStorageValue(
    STORAGE_KEY,
    (state) => ({ ...state, config: { ...state.config, "upstream-updates": config } }),
    DEFAULT_STATE,
    ForkExtensionsState,
  );
}
