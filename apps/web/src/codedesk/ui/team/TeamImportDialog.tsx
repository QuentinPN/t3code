import { part, plural, useGT } from "gt-react";
import { FileUpIcon } from "lucide-react";
import { useId, useRef, useState } from "react";

import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../../../components/ui/dialog";
import { Label } from "../../../components/ui/label";
import { Textarea } from "../../../components/ui/textarea";
import { toastManager } from "../../../components/ui/toast";
import { updateCodeDeskProfile } from "../../data/profileStore";
import { importTeam } from "../../model/team";

/** A team file is a few KB; a larger file is refused before it is read. */
const MAX_TEAM_FILE_BYTES = 1024 * 1024;

export function TeamImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const gt = useGT();
  const textId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setText("");
    setError(null);
    onOpenChange(false);
  };

  const submit = async () => {
    let added = 0;
    let refused = false;
    const written = await updateCodeDeskProfile((profile) => {
      const result = importTeam(text, profile);
      refused = !result.ok;
      if (!result.ok) return profile;
      added = result.profile.crew.length - profile.crew.length;
      return result.profile;
    });
    if (!written) {
      setError(gt`This team was saved by a newer version of CodeDesk. Update T3 Code to edit it.`);
      return;
    }
    if (refused) {
      setError(
        gt`This is neither a CodeDesk team nor an OpenSpace crew. Paste an exported team file or OpenSpace's crew.json.`,
      );
      return;
    }
    const count = added;
    if (count === 0) {
      setError(gt`Everyone in this team is already in yours.`);
      return;
    }
    toastManager.add({
      type: "success",
      title: gt`${plural(
        { count },
        {
          one: part`Added ${{ count }} member to the team`,
          other: part`Added ${{ count }} members to the team`,
        },
      )}`,
    });
    close();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogPopup className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{gt`Import a team`}</DialogTitle>
          <DialogDescription>
            {gt`Its members join the end of your team. Threads keep their current members.`}
          </DialogDescription>
          <DialogDescription>
            {gt`To bring your OpenSpace team, choose crew.json in the .open-space folder of your home folder.`}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <div className="grid gap-3">
            <Label htmlFor={textId}>{gt`Team file contents`}</Label>
            <Textarea
              id={textId}
              value={text}
              rows={8}
              spellCheck={false}
              placeholder={gt`Paste an exported team here, or choose its file.`}
              onChange={(event) => {
                setText(event.currentTarget.value);
                setError(null);
              }}
            />
            <div>
              <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
                <FileUpIcon />
                {gt`Choose a file…`}
              </Button>
              <input
                ref={fileInput}
                type="file"
                tabIndex={-1}
                aria-hidden
                accept="application/json,.json"
                className="sr-only"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (!file) return;
                  if (file.size > MAX_TEAM_FILE_BYTES) {
                    setError(gt`That file is too large to be a team file.`);
                    return;
                  }
                  void file.text().then(
                    (contents) => {
                      setText(contents);
                      setError(null);
                    },
                    () => setError(gt`That file could not be read.`),
                  );
                }}
              />
            </div>
            {error ? (
              <Alert aria-live="polite" variant="error">
                {error}
              </Alert>
            ) : null}
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            {gt`Cancel`}
          </Button>
          <Button disabled={text.trim() === ""} onClick={() => void submit()}>
            {gt({ context: "verb, add the pasted team" })`Import`}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
