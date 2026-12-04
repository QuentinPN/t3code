import { useNavigate, useSearch } from "@tanstack/react-router";

/**
 * The team editor is open while the CodeDesk settings' URL says so (`team=edit`, `member` the one
 * shown), so it survives remounts and closes when the page is left.
 */
export interface TeamEditorSearch {
  readonly team?: "edit" | undefined;
  readonly member?: string | undefined;
}

export const teamEditorSearch = (raw: Record<string, unknown>): TeamEditorSearch => ({
  team: raw.team === "edit" ? "edit" : undefined,
  member: typeof raw.member === "string" && raw.team === "edit" ? raw.member : undefined,
});

/** Where the palette and the scene open the editor: the settings page with it open. */
export const TEAM_EDITOR_LOCATION = {
  to: "/settings/codedesk",
  hash: "codedesk-team",
  search: { team: "edit" },
} as const;

/** The member the open editor asked for (null: the user, else the first), or undefined when closed. */
export function useTeamEditor() {
  const search: TeamEditorSearch = useSearch({ strict: false });
  const navigate = useNavigate();
  const go = (next: TeamEditorSearch, replace: boolean) =>
    void navigate({
      to: ".",
      search: (current: Record<string, unknown>) => ({ ...current, ...next }),
      hash: (current) => current ?? "",
      replace,
    });
  return {
    request: search.team === "edit" ? (search.member ?? null) : undefined,
    open: (memberId: string | null = null) =>
      go({ team: "edit", member: memberId ?? undefined }, false),
    close: () => go({ team: undefined, member: undefined }, true),
  };
}
