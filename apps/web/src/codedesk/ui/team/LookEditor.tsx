// Ported from OpenSpace src/command/CrewDialog.tsx (LookEditor), MIT, see ../../NOTICE.
import {
  BEARD_STYLES,
  BOTTOMS,
  EYE_STYLES,
  GEAR,
  GEAR_SLOTS,
  HAIR_STYLES,
  HATS,
  SHOES,
  TOPS,
  type CrewMember,
  type GearSlot,
  type Look,
  isCostumePiece,
} from "@t3tools/contracts";
import { Debouncer } from "@tanstack/react-pacer";
import { useGT, useMessages, type Msg } from "gt-react";
import { RotateCcwIcon, RotateCwIcon, ShuffleIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../../../components/ui/select";
import { Switch } from "../../../components/ui/switch";
import { Toggle, ToggleGroup } from "../../../components/ui/toggle-group";
import { randomUUID } from "../../../lib/utils";
import type { Direction } from "../../model/geometry";
import {
  CLOTH_COLORS,
  FANCY_SKINS,
  GLASSES_COLORS,
  HAIR_COLORS,
  SKIN_TONES,
  randomLook,
} from "../../model/look";
import {
  ACCENT_LABELS,
  BEARD_LABELS,
  BOTTOM_LABELS,
  COLOURED_BACK_GEAR,
  COLOURED_HATS,
  EYE_LABELS,
  GEAR_LABELS,
  GEAR_SLOT_LABELS,
  HAIR_LABELS,
  HAT_LABELS,
  MONTH_LABELS,
  SHOE_LABELS,
  TOP_LABELS,
} from "./lookLabels";
import { LookPreview } from "./LookPreview";
import { renameMember, setBirthday, updateLook } from "./teamEdits";

const TABS = ["face", "hair", "clothes", "accessories"] as const;
type Tab = (typeof TABS)[number];
/** The preview's arrows turn it through these, one after the other. */
const DIRECTIONS: readonly Direction[] = ["down-right", "down-left", "up-left", "up-right"];
const SKINS = [...SKIN_TONES, ...FANCY_SKINS];
const DAYS = Array.from({ length: 31 }, (_, index) => String(index + 1).padStart(2, "0"));
const MONTHS = MONTH_LABELS.map((label, index) => ({
  value: String(index + 1).padStart(2, "0"),
  label,
}));
const NO_VALUE = "none";
/** A colour dragged in the picker is saved once it rests this long. */
const COLOUR_COMMIT_MS = 250;

/** Queues colour changes and saves them together once the picker rests. */
function createColourCommitter(memberId: string, onSaved: (part: Partial<Look>) => void) {
  let pending: Partial<Look> = {};
  const debouncer = new Debouncer(
    () => {
      const part = pending;
      pending = {};
      void updateLook(memberId, part).then(() => onSaved(part));
    },
    { wait: COLOUR_COMMIT_MS },
  );
  return {
    queue: (part: Partial<Look>) => {
      pending = { ...pending, ...part };
      debouncer.maybeExecute();
    },
    drop: (part: Partial<Look>) => {
      pending = { ...pending };
      for (const key of Object.keys(part)) delete pending[key as keyof Look];
    },
    flush: () => debouncer.flush(),
  };
}

/**
 * A member's look, name and birthday. Each committed change is saved at once; a colour dragged
 * in the picker shows live and is saved when the drag rests.
 */
export function LookEditor({ member }: { member: CrewMember }) {
  const gt = useGT();
  const messages = useMessages();
  const nameId = useId();
  const [tab, setTab] = useState<Tab>("face");
  const [turn, setTurn] = useState(0);
  const [live, setLive] = useState<Partial<Look>>({});
  const [colours] = useState(() =>
    createColourCommitter(member.id, (saved) =>
      setLive((current) => {
        const next = { ...current };
        for (const [key, value] of Object.entries(saved)) {
          if (next[key as keyof Look] === value) delete next[key as keyof Look];
        }
        return next;
      }),
    ),
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A colour still being dragged when the editor closes is saved, not lost.
  useEffect(() => () => colours.flush(), [colours]);

  const look: Look = { ...member.look, ...live };
  const change = (part: Partial<Look>) => {
    colours.drop(part);
    setLive((current) => {
      const next = { ...current };
      for (const key of Object.keys(part)) delete next[key as keyof Look];
      return next;
    });
    void updateLook(member.id, part);
  };
  const drag = (part: Partial<Look>) => {
    setLive((current) => ({ ...current, ...part }));
    colours.queue(part);
  };
  const accentLabel = ACCENT_LABELS[look.top];
  const [month = "", day = ""] = member.birthday?.split("-") ?? [];
  const name = member.name.trim();

  const colourField = (label: string, colourList: readonly string[], key: ColourKey) => (
    <ColourField
      label={label}
      colours={colourList}
      value={look[key]}
      onPick={(colour) => change({ [key]: colour })}
      onDrag={(colour) => drag({ [key]: colour })}
    />
  );

  return (
    <div className="grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)]">
      <div className="flex flex-col items-center gap-3">
        <div className="rounded-lg border bg-muted/30 p-3">
          <LookPreview
            look={look}
            scale={4}
            direction={DIRECTIONS[turn] ?? "down-right"}
            label={name ? gt`Preview of ${{ name }}` : gt`Preview of the new member`}
          />
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={gt`Turn left`}
            onClick={() => setTurn((current) => (current + 3) % DIRECTIONS.length)}
          >
            <RotateCcwIcon />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={gt`Turn right`}
            onClick={() => setTurn((current) => (current + 1) % DIRECTIONS.length)}
          >
            <RotateCwIcon />
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setLive({});
              void updateLook(member.id, randomLook(randomUUID()));
            }}
          >
            <ShuffleIcon />
            {gt`Randomize`}
          </Button>
        </div>
      </div>

      <div className="grid min-w-0 content-start gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor={nameId}>{gt`Name`}</Label>
            <Input
              id={nameId}
              size="sm"
              defaultValue={member.name}
              maxLength={40}
              placeholder={gt`Their first name`}
              onBlur={(event) => {
                const typed = event.currentTarget.value.trim();
                if (typed !== member.name) void renameMember(member.id, typed);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          </div>
          <div className="grid gap-1.5">
            <Label render={<span />}>{gt`Birthday`}</Label>
            <div className="flex gap-2">
              <PlainSelect
                label={gt`Birthday month`}
                showLabel={false}
                value={month || NO_VALUE}
                options={[
                  { value: NO_VALUE, label: gt({ context: "no birthday" })`None` },
                  ...MONTHS.map((entry) => ({ value: entry.value, label: messages(entry.label) })),
                ]}
                onPick={(picked) =>
                  void setBirthday(
                    member.id,
                    picked === NO_VALUE ? null : `${picked}-${day || "01"}`,
                  )
                }
              />
              <PlainSelect
                label={gt`Birthday day`}
                showLabel={false}
                value={day || NO_VALUE}
                disabled={!month}
                options={[
                  { value: NO_VALUE, label: "–" },
                  ...DAYS.map((value) => ({ value, label: String(Number(value)) })),
                ]}
                onPick={(picked) => {
                  if (picked !== NO_VALUE) void setBirthday(member.id, `${month}-${picked}`);
                }}
              />
            </div>
          </div>
        </div>

        <ToggleGroup
          aria-label={gt`Parts of the look`}
          variant="segmented"
          value={[tab]}
          onValueChange={(next) => {
            const picked = TABS.find((candidate) => candidate === next[0]);
            if (picked) setTab(picked);
          }}
        >
          <Toggle value="face">{gt`Face`}</Toggle>
          <Toggle value="hair">{gt`Hair`}</Toggle>
          <Toggle value="clothes">{gt`Clothes`}</Toggle>
          <Toggle value="accessories">{gt`Accessories`}</Toggle>
        </ToggleGroup>

        <div className="grid gap-4">
          {tab === "face" ? (
            <>
              {colourField(gt`Skin`, SKINS, "skin")}
              <OptionSelect
                label={gt`Eyes`}
                options={EYE_STYLES}
                labels={EYE_LABELS}
                value={look.eyes}
                onPick={(eyes) => change({ eyes })}
              />
              <PlainSelect
                label={gt`Glasses`}
                value={look.sunglasses ? "sun" : look.glasses ? "on" : NO_VALUE}
                options={[
                  { value: NO_VALUE, label: gt({ context: "no glasses" })`None` },
                  { value: "on", label: gt`Glasses` },
                  { value: "sun", label: gt`Sunglasses` },
                ]}
                onPick={(picked) =>
                  change({
                    sunglasses: picked === "sun",
                    glasses: picked === "on" ? (look.glasses ?? GLASSES_COLORS[0]) : null,
                  })
                }
              />
              {look.glasses && !look.sunglasses ? (
                <ColourField
                  label={gt`Frame`}
                  colours={GLASSES_COLORS}
                  value={look.glasses}
                  onPick={(glasses) => change({ glasses })}
                  onDrag={(glasses) => drag({ glasses })}
                />
              ) : null}
            </>
          ) : null}

          {tab === "hair" ? (
            <>
              <OptionSelect
                label={gt`Hairstyle`}
                options={HAIR_STYLES}
                labels={HAIR_LABELS}
                value={look.hair}
                onPick={(hair) => change({ hair })}
              />
              {look.hair !== "none" ? colourField(gt`Hair color`, HAIR_COLORS, "hairColor") : null}
              <OptionSelect
                label={gt`Beard`}
                options={BEARD_STYLES}
                labels={BEARD_LABELS}
                value={look.beard}
                onPick={(beard) => change({ beard })}
              />
              {look.beard !== "none"
                ? colourField(gt`Beard color`, HAIR_COLORS, "beardColor")
                : null}
            </>
          ) : null}

          {tab === "clothes" ? (
            <>
              <OptionSelect
                label={gt`Hat`}
                options={HATS}
                labels={HAT_LABELS}
                value={look.hat}
                onPick={(hat) => change({ hat })}
              />
              {COLOURED_HATS.has(look.hat) && !isCostumePiece(look.hat)
                ? colourField(gt`Hat color`, CLOTH_COLORS, "hatColor")
                : null}
              <OptionSelect
                label={gt`Top`}
                options={TOPS}
                labels={TOP_LABELS}
                value={look.top}
                onPick={(top) => change({ top })}
              />
              {look.top !== "none" && !isCostumePiece(look.top)
                ? colourField(gt`Top color`, CLOTH_COLORS, "topColor")
                : null}
              {accentLabel ? colourField(messages(accentLabel), CLOTH_COLORS, "accentColor") : null}
              {look.top === "blanket" ? (
                <p className="text-muted-foreground text-xs">{gt`The blanket hides the bottom and the shoes.`}</p>
              ) : (
                <>
                  {look.top === "dress" || look.top === "overalls" ? (
                    <p className="text-muted-foreground text-xs">{gt`This top stands in for the bottom.`}</p>
                  ) : (
                    <>
                      <OptionSelect
                        label={gt`Bottom`}
                        options={BOTTOMS}
                        labels={BOTTOM_LABELS}
                        value={look.bottom}
                        onPick={(bottom) => change({ bottom })}
                      />
                      {isCostumePiece(look.bottom)
                        ? null
                        : colourField(gt`Bottom color`, CLOTH_COLORS, "bottomColor")}
                    </>
                  )}
                  <OptionSelect
                    label={gt`Shoes`}
                    options={SHOES}
                    labels={SHOE_LABELS}
                    value={look.shoes}
                    onPick={(shoes) => change({ shoes })}
                  />
                  {look.shoes !== "barefoot" && !isCostumePiece(look.shoes)
                    ? colourField(gt`Shoe color`, CLOTH_COLORS, "shoesColor")
                    : null}
                </>
              )}
            </>
          ) : null}

          {tab === "accessories" ? (
            <>
              <SwitchField
                label={gt`Headphones`}
                checked={look.headphones}
                onChange={(headphones) => change({ headphones })}
              />
              <SwitchField
                label={gt`Watch`}
                checked={look.watch}
                onChange={(watch) => change({ watch })}
              />
              {GEAR_SLOTS.map((slot) => (
                <GearSelect key={slot} slot={slot} look={look} onChange={change} />
              ))}
              {COLOURED_BACK_GEAR.has(look.backGear)
                ? colourField(gt`Back color`, CLOTH_COLORS, "backColor")
                : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

type ColourKey = {
  [Key in keyof Look]: Look[Key] extends string
    ? Key extends `${string}Color` | "skin"
      ? Key
      : never
    : never;
}[keyof Look];

function GearSelect({
  slot,
  look,
  onChange,
}: {
  slot: GearSlot;
  look: Look;
  onChange: (part: Partial<Look>) => void;
}) {
  const messages = useMessages();
  return (
    <OptionSelect
      label={messages(GEAR_SLOT_LABELS[slot])}
      options={GEAR[slot]}
      labels={GEAR_LABELS}
      value={look[slot]}
      onPick={(gear) => onChange({ [slot]: gear })}
    />
  );
}

function OptionSelect<Option extends string>({
  label,
  options,
  labels,
  value,
  onPick,
}: {
  label: string;
  options: readonly Option[];
  labels: Readonly<Record<Option, string | Msg>>;
  value: Option;
  onPick: (value: Option) => void;
}) {
  const messages = useMessages();
  return (
    <PlainSelect
      label={label}
      value={value}
      options={options.map((option) => ({ value: option, label: messages(labels[option]) }))}
      onPick={(picked) => {
        const option = options.find((candidate) => candidate === picked);
        if (option !== undefined) onPick(option);
      }}
    />
  );
}

function PlainSelect({
  label,
  value,
  options,
  onPick,
  disabled = false,
  showLabel = true,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onPick: (value: string) => void;
  disabled?: boolean;
  /** Off when a heading above already names the field; the label stays for assistive tech. */
  showLabel?: boolean;
}) {
  return (
    <div className="grid min-w-0 flex-1 gap-1.5">
      {showLabel ? <span className="text-muted-foreground text-xs">{label}</span> : null}
      <Select
        value={value}
        disabled={disabled}
        onValueChange={(picked) => {
          if (typeof picked === "string") onPick(picked);
        }}
      >
        <SelectTrigger size="sm" className="w-full min-w-0" aria-label={label}>
          <SelectValue>{options.find((option) => option.value === value)?.label}</SelectValue>
        </SelectTrigger>
        <SelectPopup>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    </div>
  );
}

function SwitchField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      <Switch checked={checked} aria-label={label} onCheckedChange={(next) => onChange(next)} />
    </div>
  );
}

/** Swatches to click, and a picker for any other colour. */
function ColourField({
  label,
  colours,
  value,
  onPick,
  onDrag,
}: {
  label: string;
  colours: readonly string[];
  value: string;
  onPick: (colour: string) => void;
  onDrag: (colour: string) => void;
}) {
  const gt = useGT();
  return (
    <div className="grid gap-1.5" role="group" aria-label={label}>
      <span className="text-muted-foreground text-xs">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {colours.map((colour) => (
          <button
            key={colour}
            type="button"
            aria-label={colour}
            aria-pressed={colour === value}
            className="size-6 rounded-md border border-black/15 outline-none focus-visible:border-ring focus-visible:inset-ring-2 focus-visible:inset-ring-background aria-pressed:border-foreground aria-pressed:inset-ring-2 aria-pressed:inset-ring-background dark:border-white/15"
            style={{ backgroundColor: colour }}
            onClick={() => onPick(colour)}
          />
        ))}
        <input
          type="color"
          aria-label={gt`Custom ${{ label }}`}
          value={value}
          className="size-6 cursor-pointer rounded-md border border-input bg-transparent p-0"
          onChange={(event) => onDrag(event.currentTarget.value)}
        />
      </div>
    </div>
  );
}
