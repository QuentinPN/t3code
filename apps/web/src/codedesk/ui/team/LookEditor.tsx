// Ported from OpenSpace src/command/CrewDialog.tsx (LookEditor), MIT, see ../../NOTICE.
import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { Tabs } from "@base-ui/react/tabs";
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
import { Redo2Icon, RotateCcwIcon, RotateCwIcon, ShuffleIcon, Undo2Icon } from "lucide-react";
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
  GLASSES_CHOICES,
  gearPart,
  glassesChoiceOf,
  wearGlasses,
  type BodyPart,
} from "./lookChoices";
import {
  canRedo,
  canUndo,
  currentLook,
  pushLook,
  redoLook,
  startHistory,
  undoLook,
  type LookHistory,
} from "./lookHistory";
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
import { pieceTile } from "./lookTiles";
import { renameMember, setBirthday, updateLook } from "./teamEdits";

const TABS = ["face", "hair", "beard", "accessories", "top", "bottom", "shoes"] as const;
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
const TAB_CLASS =
  "rounded-md px-2.5 py-1 text-muted-foreground text-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-active:bg-accent data-active:text-foreground";

/** Queues the colours dragged in the picker and commits them together once it rests. */
function createColourCommitter(commit: (part: Partial<Look>) => void) {
  let pending: Partial<Look> = {};
  const debouncer = new Debouncer(
    () => {
      const part = pending;
      pending = {};
      commit(part);
    },
    { wait: COLOUR_COMMIT_MS },
  );
  return {
    queue: (part: Partial<Look>) => {
      pending = { ...pending, ...part };
      debouncer.maybeExecute();
    },
    cancel: () => {
      pending = {};
      debouncer.cancel();
    },
    flush: () => debouncer.flush(),
  };
}

/**
 * A member's look, name and birthday, each change saved at once (`track` follows the saves). The
 * look's changes are kept while the editor is open, to undo and redo them.
 */
export function LookEditor({
  member,
  track,
}: {
  member: CrewMember;
  track: (save: Promise<unknown>) => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const nameId = useId();
  const [turn, setTurn] = useState(0);
  const [history, setHistory] = useState(() => startHistory(member.look));
  const [live, setLive] = useState<Partial<Look>>({});
  const [colours] = useState(() =>
    createColourCommitter((part) => {
      setLive({});
      setHistory((current) => pushLook(current, { ...currentLook(current), ...part }));
      track(updateLook(member.id, part));
    }),
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A colour still being dragged when the editor closes is saved, not lost.
  useEffect(() => () => colours.flush(), [colours]);

  const look: Look = { ...currentLook(history), ...live };
  const change = (part: Partial<Look>) => {
    colours.flush();
    setHistory((current) => pushLook(current, { ...currentLook(current), ...part }));
    track(updateLook(member.id, part));
  };
  const drag = (part: Partial<Look>) => {
    setLive((current) => ({ ...current, ...part }));
    colours.queue(part);
  };
  const travel = (next: LookHistory) => {
    colours.cancel();
    setLive({});
    setHistory(next);
    track(updateLook(member.id, currentLook(next)));
  };
  const [month = "", day = ""] = member.birthday?.split("-") ?? [];
  const name = member.name.trim();

  return (
    <div className="grid gap-6 md:grid-cols-[auto_minmax(0,1fr)]">
      <div className="flex flex-col items-center gap-3 md:w-56">
        <div className="rounded-lg border bg-muted/30 p-3">
          <LookPreview
            look={look}
            scale={4}
            direction={DIRECTIONS[turn] ?? "down-right"}
            label={name ? gt`Preview of ${{ name }}` : gt`Preview of the new member`}
          />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-1">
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
            size="icon-sm"
            variant="ghost"
            aria-label={gt`Undo`}
            disabled={!canUndo(history)}
            onClick={() => travel(undoLook(history))}
          >
            <Undo2Icon />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={gt`Redo`}
            disabled={!canRedo(history)}
            onClick={() => travel(redoLook(history))}
          >
            <Redo2Icon />
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => travel(pushLook(history, randomLook(randomUUID())))}
          >
            <ShuffleIcon />
            {gt({ context: "button, picks a random look" })`Random`}
          </Button>
        </div>
        <div className="grid w-full gap-3">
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
                if (typed !== member.name) track(renameMember(member.id, typed));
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
                label={gt`Birthday day`}
                value={day || NO_VALUE}
                disabled={!month}
                options={[
                  { value: NO_VALUE, label: "–" },
                  ...DAYS.map((value) => ({ value, label: String(Number(value)) })),
                ]}
                onPick={(picked) => {
                  if (picked !== NO_VALUE) track(setBirthday(member.id, `${month}-${picked}`));
                }}
              />
              <PlainSelect
                label={gt`Birthday month`}
                value={month || NO_VALUE}
                options={[
                  { value: NO_VALUE, label: gt({ context: "no birthday" })`None` },
                  ...MONTHS.map((entry) => ({ value: entry.value, label: messages(entry.label) })),
                ]}
                onPick={(picked) =>
                  track(
                    setBirthday(member.id, picked === NO_VALUE ? null : `${picked}-${day || "01"}`),
                  )
                }
              />
            </div>
          </div>
        </div>
      </div>

      <Wardrobe look={currentLook(history)} live={live} onChange={change} onDrag={drag} />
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

/** The look's parts in tabs, each a few rows of colours and of pieces to pick. */
function Wardrobe({
  look,
  live,
  onChange,
  onDrag,
}: {
  look: Look;
  /** Colours being dragged in a picker: shown in their fields, not yet on the tiles. */
  live: Partial<Look>;
  onChange: (part: Partial<Look>) => void;
  onDrag: (part: Partial<Look>) => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const [tab, setTab] = useState<Tab>("face");
  const colours = (label: string, list: readonly string[], key: ColourKey) => (
    <ColourField
      label={label}
      colours={list}
      value={live[key] ?? look[key]}
      onPick={(colour) => onChange({ [key]: colour })}
      onDrag={(colour) => onDrag({ [key]: colour })}
    />
  );
  const pieces = <Option extends string>(
    label: string,
    options: readonly Option[],
    labels: Readonly<Record<Option, string | Msg>>,
    value: Option,
    worn: (option: Option) => Partial<Look>,
    part: BodyPart | ((option: Option) => BodyPart),
  ) => (
    <Pieces
      label={label}
      value={value}
      options={options.map((option) => ({
        value: option,
        label: messages(labels[option]),
        picture: pieceTile(look, worn(option), typeof part === "function" ? part(option) : part),
      }))}
      onPick={(option) => onChange(worn(option))}
    />
  );
  const toggle = (label: string, key: "headphones" | "watch", part: BodyPart) =>
    pieces(
      label,
      ["off", "on"] as const,
      { off: gt({ context: "accessory" })`None`, on: label },
      look[key] ? "on" : "off",
      (value) => ({ [key]: value === "on" }),
      part,
    );
  const note = (text: string) => <p className="text-muted-foreground text-xs">{text}</p>;
  const accentLabel = ACCENT_LABELS[look.top];
  const slotPieces = (slot: GearSlot) =>
    pieces(
      messages(GEAR_SLOT_LABELS[slot]),
      GEAR[slot],
      GEAR_LABELS,
      look[slot],
      (gear) => ({ [slot]: gear }),
      gearPart,
    );

  return (
    <Tabs.Root
      value={tab}
      onValueChange={(next) => {
        const picked = TABS.find((candidate) => candidate === next);
        if (picked) setTab(picked);
      }}
      className="grid min-w-0 content-start gap-4"
    >
      <Tabs.List aria-label={gt`Parts of the look`} className="flex flex-wrap gap-1 border-b pb-2">
        <Tabs.Tab value="face" className={TAB_CLASS}>{gt`Face`}</Tabs.Tab>
        <Tabs.Tab value="hair" className={TAB_CLASS}>{gt`Hair`}</Tabs.Tab>
        <Tabs.Tab value="beard" className={TAB_CLASS}>{gt`Beard`}</Tabs.Tab>
        <Tabs.Tab value="accessories" className={TAB_CLASS}>{gt`Accessories`}</Tabs.Tab>
        <Tabs.Tab value="top" className={TAB_CLASS}>{gt`Top`}</Tabs.Tab>
        <Tabs.Tab value="bottom" className={TAB_CLASS}>{gt`Bottom`}</Tabs.Tab>
        <Tabs.Tab value="shoes" className={TAB_CLASS}>{gt`Shoes`}</Tabs.Tab>
      </Tabs.List>

      {/* Only the open tab draws its tiles. */}
      <Tabs.Panel value={tab} className="grid gap-5 outline-none">
        {tab === "face" ? (
          <>
            {colours(gt`Skin`, SKINS, "skin")}
            {pieces(gt`Eyes`, EYE_STYLES, EYE_LABELS, look.eyes, (eyes) => ({ eyes }), "head")}
            {pieces(
              gt`Glasses`,
              GLASSES_CHOICES,
              {
                none: gt({ context: "no glasses" })`None`,
                on: gt`Glasses`,
                sun: gt`Sunglasses`,
              },
              glassesChoiceOf(look),
              (choice) => wearGlasses(look, choice),
              "head",
            )}
            {look.glasses && !look.sunglasses ? (
              <ColourField
                label={gt`Frame`}
                colours={GLASSES_COLORS}
                value={live.glasses ?? look.glasses}
                onPick={(glasses) => onChange({ glasses })}
                onDrag={(glasses) => onDrag({ glasses })}
              />
            ) : null}
          </>
        ) : null}
        {tab === "hair" ? (
          <>
            {look.hair !== "none" ? colours(gt`Hair color`, HAIR_COLORS, "hairColor") : null}
            {pieces(
              gt`Hairstyle`,
              HAIR_STYLES,
              HAIR_LABELS,
              look.hair,
              (hair) => ({ hair }),
              "head",
            )}
          </>
        ) : null}
        {tab === "beard" ? (
          <>
            {look.beard !== "none" ? colours(gt`Beard color`, HAIR_COLORS, "beardColor") : null}
            {pieces(
              gt`Beard`,
              BEARD_STYLES,
              BEARD_LABELS,
              look.beard,
              (beard) => ({ beard }),
              "head",
            )}
          </>
        ) : null}
        {tab === "accessories" ? (
          <>
            {COLOURED_HATS.has(look.hat) && !isCostumePiece(look.hat)
              ? colours(gt`Hat color`, CLOTH_COLORS, "hatColor")
              : null}
            {pieces(gt`Hat`, HATS, HAT_LABELS, look.hat, (hat) => ({ hat }), "hat")}
            {toggle(gt`Headphones`, "headphones", "head")}
            {GEAR_SLOTS.map((slot) => (
              <div key={slot} className="grid gap-5">
                {slot === "backGear" && COLOURED_BACK_GEAR.has(look.backGear)
                  ? colours(gt`Back color`, CLOTH_COLORS, "backColor")
                  : null}
                {slotPieces(slot)}
              </div>
            ))}
            {toggle(gt`Watch`, "watch", "wrist")}
          </>
        ) : null}
        {tab === "top" ? (
          <>
            {look.top !== "none" && !isCostumePiece(look.top)
              ? colours(gt`Top color`, CLOTH_COLORS, "topColor")
              : null}
            {accentLabel ? colours(messages(accentLabel), CLOTH_COLORS, "accentColor") : null}
            {pieces(gt`Top`, TOPS, TOP_LABELS, look.top, (top) => ({ top }), "chest")}
          </>
        ) : null}
        {tab === "bottom" ? (
          <>
            {look.top === "blanket" ? (
              note(gt`The blanket hides the bottom and the shoes.`)
            ) : look.top === "dress" || look.top === "overalls" ? (
              note(gt`This top stands in for the bottom.`)
            ) : (
              <>
                {isCostumePiece(look.bottom)
                  ? null
                  : colours(gt`Bottom color`, CLOTH_COLORS, "bottomColor")}
                {pieces(
                  gt`Bottom`,
                  BOTTOMS,
                  BOTTOM_LABELS,
                  look.bottom,
                  (bottom) => ({ bottom }),
                  "legs",
                )}
              </>
            )}
          </>
        ) : null}
        {tab === "shoes" ? (
          <>
            {look.top === "blanket" ? (
              note(gt`The blanket hides the bottom and the shoes.`)
            ) : (
              <>
                {look.shoes !== "barefoot" && !isCostumePiece(look.shoes)
                  ? colours(gt`Shoe color`, CLOTH_COLORS, "shoesColor")
                  : null}
                {pieces(gt`Shoes`, SHOES, SHOE_LABELS, look.shoes, (shoes) => ({ shoes }), "feet")}
              </>
            )}
          </>
        ) : null}
      </Tabs.Panel>
    </Tabs.Root>
  );
}

/** The choices of one trait, each drawn worn by a see-through dummy: a radio group of tiles. */
function Pieces<Option extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: readonly { value: Option; label: string; picture: string }[];
  value: Option;
  onPick: (value: Option) => void;
}) {
  const labelId = useId();
  return (
    <div className="grid gap-2">
      <span id={labelId} className="font-medium text-muted-foreground text-xs">
        {label}
      </span>
      <RadioGroup
        aria-labelledby={labelId}
        value={value}
        onValueChange={(picked) => {
          const option = options.find((candidate) => candidate.value === picked);
          if (option) onPick(option.value);
        }}
        className="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-2"
      >
        {options.map((option) => (
          <RadioPrimitive.Root
            key={option.value}
            value={option.value}
            className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border bg-background p-1.5 text-center text-muted-foreground text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-checked:border-foreground data-checked:bg-accent data-checked:text-foreground"
          >
            <img
              src={option.picture}
              alt=""
              className="size-14 [image-rendering:pixelated]"
              draggable={false}
            />
            <span className="line-clamp-2 leading-tight">{option.label}</span>
          </RadioPrimitive.Root>
        ))}
      </RadioGroup>
    </div>
  );
}

/** Swatches to pick from, and a picker for any other colour. */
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
  const labelId = useId();
  return (
    <div className="grid gap-2">
      <span id={labelId} className="font-medium text-muted-foreground text-xs">
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <RadioGroup
          aria-labelledby={labelId}
          value={value}
          onValueChange={(picked) => {
            if (typeof picked === "string") onPick(picked);
          }}
          className="flex flex-row flex-wrap gap-1.5"
        >
          {colours.map((colour) => (
            <RadioPrimitive.Root
              key={colour}
              value={colour}
              aria-label={colour}
              className="size-6 cursor-pointer rounded-md border border-black/15 outline-none focus-visible:border-ring focus-visible:inset-ring-2 focus-visible:inset-ring-background data-checked:border-foreground data-checked:inset-ring-2 data-checked:inset-ring-background dark:border-white/15"
              style={{ backgroundColor: colour }}
            />
          ))}
        </RadioGroup>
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

function PlainSelect({
  label,
  value,
  options,
  onPick,
  disabled = false,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onPick: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="min-w-0 flex-1">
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
