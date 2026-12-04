// Ported from OpenSpace src/command/CrewDialog.tsx (CrewEditor), MIT, see ../../NOTICE.
import type { CrewMember } from "@t3tools/contracts";
import { useGT } from "gt-react";
import {
  MoreHorizontalIcon,
  PawPrintIcon,
  PlusIcon,
  Trash2Icon,
  UserRoundCheckIcon,
  UserRoundXIcon,
} from "lucide-react";
import { useState } from "react";

import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Dialog, DialogDescription, DialogPopup, DialogTitle } from "../../../components/ui/dialog";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "../../../components/ui/menu";
import { requestConfirmDialog } from "../../../confirmDialog";
import { randomUUID } from "../../../lib/utils";
import { useCodeDeskProfile } from "../../data/profileStore";
import { randomLook } from "../../model/look";
import { PetNameInput, PetPicker } from "../home/PetPicker";
import { LookEditor } from "./LookEditor";
import { headTile } from "./lookTiles";
import { addMember, removeTeamMember, setSelf } from "./teamEdits";

/** What the editor shows beside the list: a member by id, or the pet. */
type Page = { readonly memberId: string | null } | "pet";

const SIDE_ITEM_CLASS =
  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current=page]:bg-accent aria-[current=page]:font-medium";

/**
 * The team, laid out like a settings window: the people and the pet down the side, the one picked
 * beside. Open while `request` is defined: the member to show, or null for the user or the first.
 */
export function TeamEditorDialog({
  request,
  onClose,
}: {
  readonly request: string | null | undefined;
  readonly onClose: () => void;
}) {
  return (
    <Dialog open={request !== undefined} onOpenChange={(open) => !open && onClose()}>
      <DialogPopup className="max-w-5xl">
        {request !== undefined ? <TeamEditor initialMemberId={request} /> : null}
      </DialogPopup>
    </Dialog>
  );
}

function TeamEditor({ initialMemberId }: { initialMemberId: string | null }) {
  const gt = useGT();
  const { profile, writable } = useCodeDeskProfile();
  const [page, setPage] = useState<Page>({ memberId: initialMemberId });
  const [saving, setSaving] = useState(0);
  const track = (save: Promise<unknown>) => {
    setSaving((count) => count + 1);
    void save.finally(() => setSaving((count) => count - 1));
  };
  const people = profile.crew.toSorted((a, b) => Number(b.self === true) - Number(a.self === true));
  // A member just added is not in the profile until its save lands: it is waited for, not replaced.
  const [added, setAdded] = useState<string | null>(null);
  const found =
    page === "pet" ? undefined : profile.crew.find((member) => member.id === page.memberId);
  const adding = page !== "pet" && added !== null && page.memberId === added && !found;
  const shown = page === "pet" || adding ? null : (found ?? people[0] ?? null);

  const add = () => {
    const id = randomUUID();
    track(addMember({ id, name: "", look: randomLook(id) }));
    setAdded(id);
    setPage({ memberId: id });
  };

  return (
    <div className="grid h-[min(46rem,calc(100dvh-6rem))] min-h-0 grid-rows-[auto_minmax(0,1fr)] sm:grid-cols-[13rem_minmax(0,1fr)] sm:grid-rows-1">
      <aside className="flex min-h-0 flex-col gap-2 border-b p-3 sm:border-e sm:border-b-0">
        <Button size="sm" variant="outline" disabled={!writable} onClick={add}>
          <PlusIcon />
          {gt`Add member`}
        </Button>
        <nav aria-label={gt`Team members`} className="grid min-h-0 gap-0.5 overflow-y-auto">
          {people.map((member) => (
            <button
              key={member.id}
              type="button"
              className={SIDE_ITEM_CLASS}
              aria-current={shown?.id === member.id ? "page" : undefined}
              onClick={() => setPage({ memberId: member.id })}
            >
              <img
                src={headTile(member.look)}
                alt=""
                className="size-6 shrink-0 [image-rendering:pixelated]"
              />
              <span className="min-w-0 flex-1 truncate">{member.name.trim() || gt`Unnamed`}</span>
              {member.self ? (
                <Badge variant="secondary">{gt({ context: "the user" })`Me`}</Badge>
              ) : null}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className={`${SIDE_ITEM_CLASS} mt-auto`}
          aria-current={page === "pet" ? "page" : undefined}
          onClick={() => setPage("pet")}
        >
          <PawPrintIcon className="size-4 shrink-0" />
          {gt({ context: "the user's animal companion" })`Pet`}
        </button>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="flex items-center gap-3 border-b py-3 ps-5 pe-14">
          {shown ? (
            <img
              src={headTile(shown.look)}
              alt=""
              className="size-9 shrink-0 [image-rendering:pixelated]"
            />
          ) : page === "pet" ? (
            <PawPrintIcon className="size-6 shrink-0 text-muted-foreground" />
          ) : null}
          <div className="min-w-0 flex-1">
            <DialogTitle>
              {page === "pet"
                ? gt({ context: "the user's animal companion" })`Pet`
                : shown
                  ? shown.name.trim() || gt`Unnamed`
                  : adding
                    ? gt`Unnamed`
                    : gt`Your team`}
            </DialogTitle>
            <DialogDescription>
              {page === "pet"
                ? gt`It wanders round your home, naps, and comes to sit by you. Click it in the scene to pet it.`
                : shown?.self
                  ? gt`That’s you: your character at home. Threads never take it.`
                  : shown || adding
                    ? gt`A thread takes this character while it’s free.`
                    : gt`Threads show strangers until you add people. Each thread takes a free member, and you can mark yourself as the one at home.`}
            </DialogDescription>
          </div>
          <span className="shrink-0 text-muted-foreground text-xs" aria-live="polite">
            {saving > 0 ? gt`Saving…` : gt`Saved`}
          </span>
          {shown && writable ? <MemberActions member={shown} track={track} /> : null}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {page === "pet" ? (
            <div className="grid gap-4">
              <PetNameInput className="sm:w-64" />
              <PetPicker />
            </div>
          ) : shown && writable ? (
            <LookEditor key={shown.id} member={shown} track={track} />
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Make a member the user or not, or remove them: in the editor and the settings list. */
export function MemberActions({
  member,
  track,
}: {
  member: CrewMember;
  track: (save: Promise<unknown>) => void;
}) {
  const gt = useGT();
  const name = member.name.trim() || gt`Unnamed`;
  const remove = async () => {
    const message = `${gt`Remove ${{ name }} from the team?`}\n${gt`Their threads get another member or a stranger.`}`;
    const confirmed =
      (await requestConfirmDialog(message, { variant: "destructive" })) ?? window.confirm(message);
    if (confirmed) track(removeTeamMember(member.id));
  };
  return (
    <Menu>
      <MenuTrigger
        render={<Button size="icon-sm" variant="ghost" aria-label={gt`Actions for ${{ name }}`} />}
      >
        <MoreHorizontalIcon className="size-4" />
      </MenuTrigger>
      <MenuPopup align="end">
        {member.self ? (
          <MenuItem onClick={() => track(setSelf(member.id, false))}>
            <UserRoundXIcon />
            {gt`This is not me`}
          </MenuItem>
        ) : (
          <MenuItem onClick={() => track(setSelf(member.id, true))}>
            <UserRoundCheckIcon />
            {gt`This is me`}
          </MenuItem>
        )}
        <MenuSeparator />
        <MenuItem onClick={() => void remove()}>
          <Trash2Icon />
          {gt({ context: "verb, remove a team member" })`Remove`}
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}
