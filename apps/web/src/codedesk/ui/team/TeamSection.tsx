import type { CrewMember } from "@t3tools/contracts";
import { useGT, useLocale } from "gt-react";
import {
  ClipboardCopyIcon,
  DownloadIcon,
  FileUpIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  ShareIcon,
  Trash2Icon,
  UserRoundCheckIcon,
  UserRoundXIcon,
} from "lucide-react";
import { useState } from "react";

import { SettingsRow, SettingsSection } from "../../../components/settings/settingsLayout";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import {
  Dialog,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../../../components/ui/dialog";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "../../../components/ui/menu";
import { toastManager } from "../../../components/ui/toast";
import { requestConfirmDialog } from "../../../confirmDialog";
import { useCopyToClipboard } from "../../../hooks/useCopyToClipboard";
import { randomUUID } from "../../../lib/utils";
import { useCodeDeskProfile } from "../../data/profileStore";
import { randomLook } from "../../model/look";
import { exportTeam } from "../../model/team";
import { LookEditor } from "./LookEditor";
import { LookPreview } from "./LookPreview";
import { addMember, removeTeamMember, setSelf } from "./teamEdits";
import { TeamImportDialog } from "./TeamImportDialog";

const TEAM_FILE_NAME = "codedesk-team.json";

function saveFile(filename: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  // Revoked later so the browser can open the download stream first.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** The people threads are drawn as, edited, exported and imported. */
export function TeamSection() {
  const gt = useGT();
  const { profile, writable } = useCodeDeskProfile();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const { copyToClipboard } = useCopyToClipboard({
    onCopy: () => toastManager.add({ type: "success", title: gt`Team copied` }),
  });
  const editing = profile.crew.find((member) => member.id === editingId) ?? null;

  const add = () => {
    const id = randomUUID();
    void addMember({ id, name: "", look: randomLook(id) });
    setEditingId(id);
  };

  return (
    <SettingsSection
      id="codedesk-team"
      title={gt`Team`}
      headerAction={
        <div className="flex items-center gap-1">
          <Menu>
            <MenuTrigger
              render={<Button size="xs" variant="ghost" disabled={profile.crew.length === 0} />}
            >
              <ShareIcon />
              {gt({ context: "verb, save the team elsewhere" })`Export`}
            </MenuTrigger>
            <MenuPopup align="end">
              <MenuItem onClick={() => copyToClipboard(exportTeam(profile), undefined)}>
                <ClipboardCopyIcon />
                {gt`Copy to clipboard`}
              </MenuItem>
              <MenuItem onClick={() => saveFile(TEAM_FILE_NAME, exportTeam(profile))}>
                <DownloadIcon />
                {gt`Save as a file`}
              </MenuItem>
            </MenuPopup>
          </Menu>
          <Button
            size="xs"
            variant="ghost"
            disabled={!writable}
            onClick={() => setImportOpen(true)}
          >
            <FileUpIcon />
            {gt({ context: "verb, add members from a file" })`Import`}
          </Button>
          <Button size="xs" variant="outline" disabled={!writable} onClick={add}>
            <PlusIcon />
            {gt`Add member`}
          </Button>
        </div>
      }
    >
      {!writable ? (
        <SettingsRow
          title={gt`Saved by a newer CodeDesk`}
          description={gt`This team was saved by a newer version of CodeDesk. Update T3 Code to edit it.`}
        />
      ) : profile.crew.length === 0 ? (
        <SettingsRow
          title={gt`No team yet`}
          description={gt`Threads show strangers until you add people. Each thread takes a free member, and you can mark yourself as the one at home.`}
        />
      ) : (
        profile.crew.map((member) => (
          <MemberRow key={member.id} member={member} onEdit={() => setEditingId(member.id)} />
        ))
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditingId(null)}>
        <DialogPopup className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {editing?.name.trim() ? gt`Edit ${{ name: editing.name.trim() }}` : gt`New member`}
            </DialogTitle>
          </DialogHeader>
          <DialogPanel>
            {editing ? <LookEditor key={editing.id} member={editing} /> : null}
          </DialogPanel>
        </DialogPopup>
      </Dialog>
      <TeamImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </SettingsSection>
  );
}

function MemberRow({ member, onEdit }: { member: CrewMember; onEdit: () => void }) {
  const gt = useGT();
  const locale = useLocale();
  const name = member.name.trim() || gt`Unnamed`;
  const [month, day] = member.birthday?.split("-").map(Number) ?? [];
  const birthday =
    month && day
      ? new Date(2000, month - 1, day).toLocaleDateString(locale, { month: "long", day: "numeric" })
      : null;

  const remove = async () => {
    const message = `${gt`Remove ${{ name }} from the team?`}\n${gt`Their threads get another member or a stranger.`}`;
    const confirmed =
      (await requestConfirmDialog(message, { variant: "destructive" })) ?? window.confirm(message);
    if (confirmed) void removeTeamMember(member.id);
  };

  return (
    <SettingsRow
      devicePreference
      title={
        <span className="flex min-w-0 items-center gap-2">
          <LookPreview look={member.look} scale={1} />
          <span className="truncate">{name}</span>
          {member.self ? (
            <Badge variant="secondary">{gt({ context: "the user" })`Me`}</Badge>
          ) : null}
        </span>
      }
      description={birthday ? gt`Birthday: ${{ birthday }}` : undefined}
      control={
        <div className="flex items-center gap-1">
          <Button size="xs" variant="outline" onClick={onEdit}>
            <PencilIcon />
            {gt`Edit`}
          </Button>
          <Menu>
            <MenuTrigger
              render={
                <Button size="icon-sm" variant="ghost" aria-label={gt`Actions for ${{ name }}`} />
              }
            >
              <MoreHorizontalIcon className="size-4" />
            </MenuTrigger>
            <MenuPopup align="end">
              {member.self ? (
                <MenuItem onClick={() => void setSelf(member.id, false)}>
                  <UserRoundXIcon />
                  {gt`This is not me`}
                </MenuItem>
              ) : (
                <MenuItem onClick={() => void setSelf(member.id, true)}>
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
        </div>
      }
    />
  );
}
