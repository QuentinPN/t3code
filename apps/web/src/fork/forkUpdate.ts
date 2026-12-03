import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { useRef } from "react";

import { toastManager } from "../components/ui/toast";
import {
  finalizePromotedDraftThreadByRef,
  markPromotedDraftThreadByRef,
  readComposerDraftPrompt,
  restoreFailedDraftThread,
  useComposerDraftStore,
} from "../composerDraftStore";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { m } from "../i18n/messages";
import { newMessageId } from "../lib/utils";
import { useProjects } from "../state/entities";
import { threadEnvironment } from "../state/threads";
import { useOrchestrationCommand } from "../state/use-orchestration-command";
import { buildThreadRouteParams } from "../threadRoutes";
import { useUpstreamUpdatesConfig } from "./extensions";

// A prompt for the agent, not UI copy. It names the skill file because the `.claude/skills`
// symlink is not materialized on Windows, so a slash command would not resolve there.
const FORK_UPDATE_PROMPT =
  "Mets à jour le fork : suis la procédure de .agents/skills/fork-update/SKILL.md";

/** The project configured to run the update, once its environment has loaded. */
export function useForkUpdateProject() {
  const config = useUpstreamUpdatesConfig();
  return useProjects().find(
    (candidate) =>
      candidate.id === config.projectId && candidate.environmentId === config.environmentId,
  );
}

/**
 * Starts a thread in the configured project that runs the fork update, with the model, runtime
 * and interaction defaults a new draft there would get. Without a project it opens the
 * extension's settings to pick one.
 */
export function useStartForkUpdate() {
  const gt = useGT();
  const navigate = useNavigate();
  const handleNewThread = useNewThreadHandler();
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, { reportFailure: false });
  const project = useForkUpdateProject();

  const starting = useRef(false);

  const fail = (description: string) =>
    toastManager.add({
      type: "error",
      title: gt`Could not start the fork update`,
      description,
    });

  const start = async () => {
    if (project === undefined) {
      await navigate({ to: "/settings/extensions" });
      return;
    }
    // The draft resolves the project's defaults; it is then sent as is.
    const opened = await handleNewThread(scopeProjectRef(project.environmentId, project.id), {
      prompt: FORK_UPDATE_PROMPT,
    }).catch(() => null);
    if (opened === null) return fail(gt`T3 Code could not open a new thread.`);
    const draftStore = useComposerDraftStore.getState();
    const session = draftStore.getDraftSession(opened.draftId);
    const draft = draftStore.getComposerDraft(opened.draftId);
    const modelSelection = draft?.activeProvider
      ? draft.modelSelectionByProvider[draft.activeProvider]
      : undefined;
    // A draft that already held the user's text or has no model stays open for them to send.
    if (readComposerDraftPrompt(opened.draftId) !== FORK_UPDATE_PROMPT) {
      return fail(gt`Send or clear your current draft in this project first.`);
    }
    if (session === null || modelSelection === undefined) return;

    const threadRef = scopeThreadRef(project.environmentId, opened.threadId);
    markPromotedDraftThreadByRef(threadRef);
    const createdAt = new Date().toISOString();
    const result = await startTurn({
      environmentId: project.environmentId,
      input: {
        threadId: opened.threadId,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: FORK_UPDATE_PROMPT,
          attachments: [],
        },
        modelSelection,
        runtimeMode: session.runtimeMode,
        interactionMode: session.interactionMode,
        bootstrap: {
          createThread: {
            projectId: project.id,
            title: gt`Update fork`,
            modelSelection,
            runtimeMode: session.runtimeMode,
            interactionMode: session.interactionMode,
            branch: null,
            worktreePath: null,
            createdAt,
          },
        },
        createdAt,
      },
    });
    if (result._tag === "Failure") {
      restoreFailedDraftThread(opened.draftId, session, opened.threadId);
      return fail(
        thrownErrorMessage(squashAtomCommandFailure(result), m) ?? gt`An error occurred.`,
      );
    }
    finalizePromotedDraftThreadByRef(threadRef);
    await navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(threadRef),
    });
  };

  return async () => {
    if (starting.current) return;
    starting.current = true;
    await start().finally(() => {
      starting.current = false;
    });
  };
}
