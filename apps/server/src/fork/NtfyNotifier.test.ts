import { describe, expect, it } from "@effect/vitest";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import type { RelayAgentActivityState } from "@t3tools/contracts/relay";

import { ntfyMessageForActivity, ntfyPublishRequest } from "./NtfyNotifier.ts";

const state: RelayAgentActivityState = {
  environmentId: EnvironmentId.make("env/1 é"),
  threadId: ThreadId.make("thread:42"),
  projectTitle: "Projet",
  threadTitle: "Réparer le déploiement 🚀",
  phase: "waiting_for_approval",
  headline: "Approval needed",
  modelTitle: "Model",
  updatedAt: "2026-09-04T12:00:00.000Z",
  deepLink: "t3code://unused",
};

const settings = {
  enabled: true,
  serverUrl: "http://ntfy.tailnet:8080/",
  topic: "t3-phone",
  token: "",
};

describe("ntfyPublishRequest", () => {
  it("publishes JSON to the server root so non-ASCII titles survive", () => {
    const request = ntfyPublishRequest(settings, ntfyMessageForActivity(state));
    expect(request.url).toBe("http://ntfy.tailnet:8080/");
    expect(request.body).toMatchObject({
      topic: "t3-phone",
      title: "Réparer le déploiement 🚀",
      priority: 4,
    });
  });

  it("opens the thread in the fork app with encoded ids", () => {
    const request = ntfyPublishRequest(settings, ntfyMessageForActivity(state));
    expect(request.body.click).toBe("t3fork://threads/env%2F1%20%C3%A9/thread%3A42");
  });

  it("sends the access token as a bearer token only when one is set", () => {
    const message = ntfyMessageForActivity(state);
    expect(ntfyPublishRequest({ ...settings, token: "tk_secret" }, message).headers).toEqual({
      authorization: "Bearer tk_secret",
    });
    expect(ntfyPublishRequest(settings, message).headers).toEqual({});
  });
});
