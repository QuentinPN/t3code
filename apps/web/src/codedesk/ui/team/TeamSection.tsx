import type { CrewMember } from "@t3tools/contracts";
import { useGT, useLocale } from "gt-react";
import {
  ClipboardCopyIcon,
  DownloadIcon,
  FileUpIcon,
  PencilIcon,
  ShareIcon,
  UsersRoundIcon,
} from "lucide-react";
import { useState } from "react";

import { SettingsRow, SettingsSection } from "../../../components/settings/settingsLayout";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../../../components/ui/menu";
import { toastManager } from "../../../components/ui/toast";
import { useCopyToClipboard } from "../../../hooks/useCopyToClipboard";
import { useCodeDeskProfile } from "../../data/profileStore";
import { exportTeam } from "../../model/team";
import { headTile } from "./lookTiles";
import { useTeamEditor } from "./teamEditor";
import { MemberActions, TeamEditorDialog } from "./TeamEditorDialog";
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

/** The people threads are drawn as, listed, exported and imported; edited in the team editor. */
export function TeamSection() {
  const gt = useGT();
  const { profile, writable } = useCodeDeskProfile();
  const [importOpen, setImportOpen] = useState(false);
  const editor = useTeamEditor();
  const { copyToClipboard } = useCopyToClipboard({
    onCopy: () => toastManager.add({ type: "success", title: gt`Team copied` }),
  });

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
          <Button size="xs" variant="outline" disabled={!writable} onClick={() => editor.open()}>
            <UsersRoundIcon />
            {gt`Edit team`}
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
          <MemberRow key={member.id} member={member} onEdit={() => editor.open(member.id)} />
        ))
      )}

      <TeamEditorDialog request={editor.request} onClose={editor.close} />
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

  return (
    <SettingsRow
      devicePreference
      title={
        <span className="flex min-w-0 items-center gap-2">
          <img
            src={headTile(member.look)}
            alt=""
            className="size-6 shrink-0 [image-rendering:pixelated]"
          />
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
          <MemberActions member={member} track={(save) => void save} />
        </div>
      }
    />
  );
}
