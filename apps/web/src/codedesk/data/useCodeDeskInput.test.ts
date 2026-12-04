import { EnvironmentId, ProjectId } from "@t3tools/contracts";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/models";
import { describe, expect, it } from "vite-plus/test";

import { codeDeskProjects } from "./useCodeDeskInput";

const local = EnvironmentId.make("local");
const remote = EnvironmentId.make("remote");
const app = ProjectId.make("app");

describe("codeDeskProjects", () => {
  it("gives the same repo on two environments one room, keyed by its representative", () => {
    const representative = { environmentId: local, id: app } as EnvironmentProject;
    const { projects, roomKeyOf } = codeDeskProjects([
      {
        label: "App",
        representative,
        memberProjectRefs: [scopeProjectRef(local, app), scopeProjectRef(remote, app)],
      },
    ]);
    expect(projects).toEqual([{ key: "local:app", label: "App" }]);
    expect(roomKeyOf.get("remote:app")).toBe("local:app");
    expect(roomKeyOf.get("local:app")).toBe("local:app");
  });
});
