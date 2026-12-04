import { parseScopedThreadKey } from "@t3tools/client-runtime/environment";
import type { CodeDeskProfile, CrewMember, Look } from "@t3tools/contracts";

import { hashOf } from "./hash.ts";
import { strangerLook } from "./look.ts";

/** First names for threads no team member holds; proper nouns, so not translated. */
const STRANGER_NAMES = [
  "Alice",
  "Arthur",
  "Bernard",
  "Bob",
  "Camille",
  "Chloé",
  "Clara",
  "Daniel",
  "Eva",
  "Félix",
  "Gabin",
  "Hugo",
  "Inès",
  "Iris",
  "Jade",
  "Jean",
  "Jules",
  "Léa",
  "Léon",
  "Lina",
  "Louis",
  "Lucie",
  "Manon",
  "Marius",
  "Mila",
  "Noé",
  "Nina",
  "Oscar",
  "Paul",
  "Rose",
  "Sacha",
  "Simon",
  "Théo",
  "Victor",
  "Yasmine",
  "Zoé",
] as const;

/** The first name free on the list from the thread's own start, numbered once the list runs out. */
function strangerName(threadKey: string, taken: Set<string>): string {
  const start = hashOf(threadKey);
  for (let round = 1; ; round++) {
    for (let step = 0; step < STRANGER_NAMES.length; step++) {
      const base = STRANGER_NAMES[(start + step) % STRANGER_NAMES.length] ?? "";
      const name = round === 1 ? base : `${base} ${round}`;
      if (!taken.has(name)) {
        taken.add(name);
        return name;
      }
    }
  }
}

/** A character's tooltip: who they are, then the thread's task. */
export const castLabel = ({ name, title }: { readonly name?: string; readonly title: string }) =>
  name ? `${name} · ${title}` : title;

/** Who a thread's character is: a team member, or a named stranger when no member was free. */
export interface CastEntry {
  readonly memberId?: string;
  readonly name?: string;
  readonly look: Look;
}

type Assignments = Readonly<Record<string, string>>;

export interface PresentThread {
  /** "environmentId:threadId" */
  readonly key: string;
  /** Epoch ms: the oldest thread takes the first free member. */
  readonly createdAt: number;
}

export interface CastInput {
  readonly crew: readonly CrewMember[];
  /** "environmentId:threadId" → member id. */
  readonly assignments: Assignments;
  readonly presentThreads: readonly PresentThread[];
  /**
   * Environments whose whole thread list is loaded, and their threads still around (neither
   * archived nor deleted): an assignment to another thread of theirs is dropped. Assignments in
   * other environments (a disconnected remote) are kept.
   */
  readonly known?: {
    readonly environmentIds: ReadonlySet<string>;
    readonly threadKeys: ReadonlySet<string>;
  };
}

const sameAssignments = (a: Assignments, b: Assignments) => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

const isGone = (threadKey: string, known: CastInput["known"]) => {
  if (!known) return false;
  const environmentId = parseScopedThreadKey(threadKey)?.environmentId;
  return (
    environmentId !== undefined &&
    known.environmentIds.has(environmentId) &&
    !known.threadKeys.has(threadKey)
  );
};

/**
 * Every present thread's character. A thread keeps its assigned member while that member holds no
 * other present thread; otherwise it takes the first free member of the team (never `self`), or a
 * stranger with a first name no team member or other stranger wears. Two present threads can name the same member when one came back after the member moved
 * on: the later assignment (the last key in insertion order, which `assignMember` keeps) wins.
 */
export function resolveCast(input: CastInput): {
  readonly castByThread: ReadonlyMap<string, CastEntry>;
  /** Null when the stored assignments are still right. */
  readonly assignmentsToPersist: Record<string, string> | null;
} {
  const members = new Map(
    input.crew.filter((member) => !member.self).map((member) => [member.id, member]),
  );
  const presentKeys = input.presentThreads
    .toSorted((a, b) => a.createdAt - b.createdAt || a.key.localeCompare(b.key))
    .map(({ key }) => key);
  const present = new Set(presentKeys);
  const next: Record<string, string> = {};
  for (const [threadKey, memberId] of Object.entries(input.assignments)) {
    if (members.has(memberId) && !isGone(threadKey, input.known)) next[threadKey] = memberId;
  }

  const holderOf = new Map<string, string>();
  for (const [threadKey, memberId] of Object.entries(next).toReversed()) {
    if (!present.has(threadKey)) continue;
    if (holderOf.has(memberId)) delete next[threadKey];
    else holderOf.set(memberId, threadKey);
  }

  const free = [...members.values()].filter((member) => !holderOf.has(member.id));
  const castByThread = new Map<string, CastEntry>();
  const strangers: string[] = [];
  for (const threadKey of presentKeys) {
    if (castByThread.has(threadKey)) continue;
    const assigned = next[threadKey];
    let member = assigned === undefined ? undefined : members.get(assigned);
    if (!member) {
      member = free.shift();
      if (member) next[threadKey] = member.id;
    }
    if (member) {
      castByThread.set(threadKey, { memberId: member.id, name: member.name, look: member.look });
    } else {
      strangers.push(threadKey);
    }
  }
  // Oldest first, so a newcomer never takes the name an older stranger already wears.
  const takenNames = new Set(input.crew.map(({ name }) => name.trim()));
  for (const threadKey of strangers) {
    castByThread.set(threadKey, {
      name: strangerName(threadKey, takenNames),
      look: strangerLook(threadKey),
    });
  }

  return {
    castByThread,
    assignmentsToPersist: sameAssignments(next, input.assignments) ? null : next,
  };
}

/**
 * Puts `memberId` on `threadKey`. The member leaves the present thread it held, which falls back to
 * the automatic rules; the assignment is written last so it wins over older ones naming the member.
 * The user's own character (`self`) stays at home: the profile comes back unchanged.
 */
export function assignMember(
  profile: CodeDeskProfile,
  memberId: string,
  threadKey: string,
  presentThreadKeys: readonly string[],
): CodeDeskProfile {
  const member = profile.crew.find(({ id }) => id === memberId);
  if (!member || member.self) return profile;
  const present = new Set(presentThreadKeys);
  const next: Record<string, string> = {};
  for (const [key, assigned] of Object.entries(profile.assignments)) {
    if (key === threadKey || (assigned === memberId && present.has(key))) continue;
    next[key] = assigned;
  }
  next[threadKey] = memberId;
  return { ...profile, assignments: next };
}

/** The profile without the member, nor the threads assigned to it. */
export function removeMember(profile: CodeDeskProfile, memberId: string): CodeDeskProfile {
  return {
    ...profile,
    crew: profile.crew.filter(({ id }) => id !== memberId),
    assignments: Object.fromEntries(
      Object.entries(profile.assignments).filter(([, member]) => member !== memberId),
    ),
  };
}
