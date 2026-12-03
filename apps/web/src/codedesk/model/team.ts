import { decodeCrew, type CodeDeskProfile } from "@t3tools/contracts";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { randomUUID } from "../../lib/utils";

const TEAM_FORMAT = "codedesk-team";

const TeamFile = Schema.fromJsonString(
  Schema.Struct({
    format: Schema.Literal(TEAM_FORMAT),
    version: Schema.Literal(1),
    crew: Schema.Unknown,
  }),
);
const decodeTeamFile = Schema.decodeUnknownOption(TeamFile);

/** The team alone (no assignments: threads belong to this device's environments), as a file. */
export function exportTeam(profile: CodeDeskProfile): string {
  return JSON.stringify({ format: TEAM_FORMAT, version: 1, crew: profile.crew }, null, 2);
}

export type ImportTeamResult =
  | { readonly ok: true; readonly profile: CodeDeskProfile }
  | { readonly ok: false; readonly error: "not-a-team" };

/**
 * Adds an exported team after the current one. An imported member whose id is taken gets a new
 * one, and loses `self` when the team already has the user, so every assignment stays valid.
 */
export function importTeam(json: string, profile: CodeDeskProfile): ImportTeamResult {
  const file = Option.getOrUndefined(decodeTeamFile(json));
  if (!file) return { ok: false, error: "not-a-team" };
  const ids = new Set(profile.crew.map(({ id }) => id));
  let hasSelf = profile.crew.some((member) => member.self);
  const imported = decodeCrew(file.crew).map((member) => {
    const id = ids.has(member.id) ? randomUUID() : member.id;
    ids.add(id);
    const { self: _self, ...rest } = member;
    const self = member.self === true && !hasSelf;
    hasSelf ||= self;
    return self ? { ...rest, id, self } : { ...rest, id };
  });
  return { ok: true, profile: { ...profile, crew: [...profile.crew, ...imported] } };
}
