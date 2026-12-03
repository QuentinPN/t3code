import type { CodeDeskProfile, CrewMember, Look } from "@t3tools/contracts";

import { updateCodeDeskProfile } from "../../data/profileStore";
import { removeMember } from "../../model/crew";

const withoutSelf = ({ self: _self, ...member }: CrewMember): CrewMember => member;

function editMember(memberId: string, edit: (member: CrewMember) => CrewMember) {
  return updateCodeDeskProfile((profile) => ({
    ...profile,
    crew: profile.crew.map((member) => (member.id === memberId ? edit(member) : member)),
  }));
}

export function addMember(member: CrewMember) {
  return updateCodeDeskProfile((profile) => ({ ...profile, crew: [...profile.crew, member] }));
}

export function removeTeamMember(memberId: string) {
  return updateCodeDeskProfile((profile) => removeMember(profile, memberId));
}

/** Merged into the stored look, so quick edits of different traits never undo each other. */
export function updateLook(memberId: string, part: Partial<Look>) {
  return editMember(memberId, (member) => ({ ...member, look: { ...member.look, ...part } }));
}

export function renameMember(memberId: string, name: string) {
  return editMember(memberId, (member) => ({ ...member, name }));
}

/** `birthday` is "MM-DD", or null to forget it. */
export function setBirthday(memberId: string, birthday: string | null) {
  return editMember(memberId, ({ birthday: _birthday, ...member }) =>
    birthday === null ? member : { ...member, birthday },
  );
}

/**
 * Makes `memberId` the user, or no longer the user. The user is at home, never on a thread, so
 * the threads assigned to them go back to the automatic rules.
 */
export function setSelf(memberId: string, self: boolean) {
  return updateCodeDeskProfile((profile): CodeDeskProfile => ({
    ...profile,
    crew: profile.crew.map((member) =>
      member.id === memberId && self ? { ...member, self: true } : withoutSelf(member),
    ),
    assignments: self
      ? Object.fromEntries(
          Object.entries(profile.assignments).filter(([, member]) => member !== memberId),
        )
      : profile.assignments,
  }));
}
