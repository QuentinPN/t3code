import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as SchemaTransformation from "effect/SchemaTransformation";

/** Which interface this device shows. Device data: never synced. */
export const CodeDeskMode = Schema.Literals(["classic", "codedesk"]);
export type CodeDeskMode = typeof CodeDeskMode.Type;

export const DEFAULT_CODEDESK_MODE: CodeDeskMode = "classic";

// The traits of a look, ported from OpenSpace shared/look.ts (MIT, see apps/web/src/codedesk/NOTICE).
// Dress-up pieces come after the everyday ones in each list.
export const WARDROBE_HAIR = [
  "topknot",
  "dreadlocks",
  "mullet",
  "punkSpikes",
  "wavy",
  "coils",
  "undercut",
  "geisha",
  "twinTails",
  "vikingBraids",
  "emo",
  "tonsure",
] as const;
const WARDROBE_EYES = [
  "angry",
  "wink",
  "tired",
  "starry",
  "sparkly",
  "cyborg",
  "laughing",
] as const;
const WARDROBE_TOPS = [
  "bomber",
  "kimono",
  "spacesuit",
  "armor",
  "wizardCape",
  "pirateShirt",
  "hawaiian",
  "sailor",
  "labCoat",
  "chainmail",
  "captainVest",
  "cardigan",
  "apron",
  "overalls",
  "jersey",
  "bikerJacket",
] as const;
const WARDROBE_BOTTOMS = [
  "hakama",
  "pleatedSkirt",
  "cargo",
  "swimShorts",
  "greaves",
  "kilt",
  "joggers",
] as const;
const WARDROBE_SHOES = [
  "geta",
  "pirateBoots",
  "spaceBoots",
  "clogs",
  "rollerSkates",
  "flippers",
  "sabatons",
] as const;
const WARDROBE_HATS = [
  "spaceHelmet",
  "tricorne",
  "wizardHat",
  "greatHelm",
  "hachimaki",
  "sunHat",
  "catEars",
  "flowerCrown",
  "cowboyHat",
] as const;
/** Costume pieces: drawn in their character's colours, not the look's. */
const COSTUME_TOPS = [
  "narutoJacket",
  "zoroShirt",
  "luffyVest",
  "sanjiSuit",
  "kakashiVest",
] as const;
const COSTUME_BOTTOMS = [
  "narutoPants",
  "zoroPants",
  "luffyShorts",
  "sanjiPants",
  "kakashiPants",
] as const;
const COSTUME_SHOES = [
  "narutoSandals",
  "zoroBoots",
  "luffySandals",
  "sanjiShoes",
  "kakashiSandals",
] as const;
const COSTUME_HATS = ["leafBand", "leafBandTilted", "bandana", "strawHat"] as const;
const COSTUME_PIECES: ReadonlySet<string> = new Set([
  ...COSTUME_TOPS,
  ...COSTUME_BOTTOMS,
  ...COSTUME_SHOES,
  ...COSTUME_HATS,
]);
export const isCostumePiece = (piece: string) => COSTUME_PIECES.has(piece);

export const EYE_STYLES = ["round", "wide", "sleepy", "lashes", "happy", ...WARDROBE_EYES] as const;
export const HAIR_STYLES = [
  "none",
  "buzz",
  "short",
  "sidePart",
  "sweep",
  "curly",
  "quiff",
  "spiky",
  "mohawk",
  "afro",
  "pigtails",
  "bob",
  "ponytail",
  "bun",
  "braids",
  "long",
  "bangs",
  ...WARDROBE_HAIR,
] as const;
export const BEARD_STYLES = [
  "none",
  "stubble",
  "mustache",
  "short",
  "chinstrap",
  "full",
  "long",
  "handlebar",
  "goatee",
] as const;
export const TOPS = [
  "tshirt",
  "tank",
  "vneck",
  "polo",
  "shirt",
  "hoodie",
  "sweater",
  "jacket",
  "suit",
  "threePiece",
  "tracksuit",
  "dress",
  "blanket",
  "none",
  ...COSTUME_TOPS,
  ...WARDROBE_TOPS,
] as const;
export const BOTTOMS = [
  "pants",
  "shorts",
  "skirt",
  "tracksuit",
  ...COSTUME_BOTTOMS,
  ...WARDROBE_BOTTOMS,
] as const;
export const SHOES = [
  "shoes",
  "sneakers",
  "boots",
  "heels",
  "sandals",
  "flipflops",
  "barefoot",
  ...COSTUME_SHOES,
  ...WARDROBE_SHOES,
] as const;
export const HATS = [
  "none",
  "cap",
  "beanie",
  "beret",
  "tophat",
  "party",
  "gold",
  "santa",
  "crown",
  "bunny",
  ...COSTUME_HATS,
  ...WARDROBE_HATS,
] as const;
/** At most one accessory per place on the body, so they can be worn together. */
export const GEAR = {
  eyeGear: ["none", "visor", "goggles", "eyePatch", "monocle"],
  faceGear: ["none", "whiskers", "scar", "mask", "cigarette", "earbuds"],
  neckGear: ["none", "lei", "scarf"],
  shoulderGear: ["none", "parrot", "cat"],
  backGear: [
    "none",
    "backpack",
    "jetpack",
    "backSword",
    "guitar",
    "shell",
    "wings",
    "quiver",
    "shield",
  ],
  waistGear: ["none", "swords", "katana"],
  handGear: ["none", "staff", "lantern"],
} as const;
export type GearSlot = keyof typeof GEAR;
export const GEAR_SLOTS = Object.keys(GEAR) as GearSlot[];

/** Colours are "#rrggbb", lowercase; an uppercase one is read as its lowercase. */
const HexColor = Schema.String.pipe(
  Schema.decodeTo(
    Schema.String.check(Schema.isPattern(/^#[0-9a-f]{6}$/)),
    SchemaTransformation.transform({
      decode: (color) => color.toLowerCase(),
      encode: (color) => color,
    }),
  ),
);

/** A trait that decodes to `fallback` when missing or unknown (a later version's value), never failing the look. */
const trait = <S extends Schema.Top>(schema: S, fallback: S["Type"]) => {
  const lenient = Schema.catchDecoding<S>(() => Effect.succeedSome(fallback))(schema);
  return Schema.withDecodingDefaultType<typeof lenient>(Effect.succeed(fallback))(lenient);
};

const DEFAULT_HAT_COLOR = "#2b4fb3";
const DEFAULT_BACK_COLOR = "#5fae5f";
const HAIR_BROWN = "#3b2a20";

/**
 * How a crew member looks. A blanket covers the trousers and the shoes, a dress the trousers;
 * `glasses` is the frames' colour; `accentColor` the tie of a three-piece suit, the stripes of a
 * tracksuit and the shirt under a jacket; `hatColor` colours a plain hat, `backColor` a shell.
 */
export const Look = Schema.Struct({
  skin: trait(HexColor, "#f2c095"),
  eyes: trait(Schema.Literals(EYE_STYLES), "round"),
  hair: trait(Schema.Literals(HAIR_STYLES), "short"),
  hairColor: trait(HexColor, HAIR_BROWN),
  beard: trait(Schema.Literals(BEARD_STYLES), "none"),
  beardColor: trait(HexColor, HAIR_BROWN),
  glasses: trait(Schema.NullOr(HexColor), null),
  sunglasses: trait(Schema.Boolean, false),
  headphones: trait(Schema.Boolean, false),
  hat: trait(Schema.Literals(HATS), "none"),
  hatColor: trait(HexColor, DEFAULT_HAT_COLOR),
  top: trait(Schema.Literals(TOPS), "tshirt"),
  topColor: trait(HexColor, "#4d8dff"),
  accentColor: trait(HexColor, "#8b919c"),
  bottom: trait(Schema.Literals(BOTTOMS), "pants"),
  bottomColor: trait(HexColor, "#2c3a66"),
  shoes: trait(Schema.Literals(SHOES), "sneakers"),
  shoesColor: trait(HexColor, "#2a2d36"),
  watch: trait(Schema.Boolean, false),
  backColor: trait(HexColor, DEFAULT_BACK_COLOR),
  eyeGear: trait(Schema.Literals(GEAR.eyeGear), "none"),
  faceGear: trait(Schema.Literals(GEAR.faceGear), "none"),
  neckGear: trait(Schema.Literals(GEAR.neckGear), "none"),
  shoulderGear: trait(Schema.Literals(GEAR.shoulderGear), "none"),
  backGear: trait(Schema.Literals(GEAR.backGear), "none"),
  waistGear: trait(Schema.Literals(GEAR.waistGear), "none"),
  handGear: trait(Schema.Literals(GEAR.handGear), "none"),
});
export type Look = typeof Look.Type;

/** Every trait at its fallback: the look of a member saved without one. */
export const DEFAULT_LOOK: Look = Schema.decodeSync(Look)({});

/** Someone of the user's team. `self` is the user's own character, at home; `birthday` is "MM-DD". */
export const CrewMember = Schema.Struct({
  id: Schema.NonEmptyString,
  name: Schema.String,
  look: trait(Look, DEFAULT_LOOK),
  birthday: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^\d\d-\d\d$/))).pipe(
    Schema.catchDecoding(() => Effect.succeedNone),
  ),
  self: Schema.optionalKey(Schema.Literal(true)),
});
export type CrewMember = typeof CrewMember.Type;

const decodeCrewMember = Schema.decodeUnknownOption(CrewMember);

/** Members that do not decode are dropped, as are repeated ids and any `self` after the first. */
export function decodeCrew(input: unknown): ReadonlyArray<CrewMember> {
  if (!Array.isArray(input)) return [];
  const ids = new Set<string>();
  let hasSelf = false;
  return input.flatMap((raw): CrewMember[] => {
    const member = Option.getOrUndefined(decodeCrewMember(raw));
    if (!member || ids.has(member.id)) return [];
    ids.add(member.id);
    if (!member.self) return [member];
    if (hasSelf) {
      const { self: _self, ...rest } = member;
      return [rest];
    }
    hasSelf = true;
    return [member];
  });
}

const StoredCrew = Schema.Unknown.pipe(
  Schema.decodeTo(
    Schema.Array(Schema.toType(CrewMember)),
    SchemaTransformation.transform({
      decode: decodeCrew,
      encode: (crew): unknown => crew,
    }),
  ),
);

/** Entries that are not a string to a string are dropped, the others kept. */
function decodeAssignments(input: unknown): Readonly<Record<string, string>> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return {};
  return Object.fromEntries(
    Object.entries(input).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

const StoredAssignments = Schema.Unknown.pipe(
  Schema.decodeTo(
    Schema.Record(Schema.String, Schema.String),
    SchemaTransformation.transform({
      decode: decodeAssignments,
      encode: (assignments): unknown => assignments,
    }),
  ),
);

/** Strings are kept once each, in order; anything else is dropped. */
function decodeKeys(input: unknown): ReadonlyArray<string> {
  if (!Array.isArray(input)) return [];
  return [...new Set(input.filter((key): key is string => typeof key === "string"))];
}

const StoredKeys = Schema.Unknown.pipe(
  Schema.decodeTo(
    Schema.Array(Schema.String),
    SchemaTransformation.transform({ decode: decodeKeys, encode: (keys): unknown => keys }),
  ),
);

/**
 * How project rooms get their ambiance: one picked by each project's key, the `same` one for all,
 * or the one chosen per project (the random pick for a project without one).
 */
const CODEDESK_AMBIANCE_MODES = ["random", "same", "perProject"] as const;
export type CodeDeskAmbianceMode = (typeof CODEDESK_AMBIANCE_MODES)[number];
export const DEFAULT_CODEDESK_AMBIANCE = "office";

/** Ids stay as stored, so one only a later version draws survives a sync; the scene falls back. */
const CodeDeskAmbianceChoice = Schema.Struct({
  mode: trait(Schema.Literals(CODEDESK_AMBIANCE_MODES), "random"),
  same: trait(Schema.NonEmptyString, DEFAULT_CODEDESK_AMBIANCE),
  /** "environmentId:projectId" → ambiance id. */
  perProject: StoredAssignments.pipe(Schema.withDecodingDefault(Effect.succeed({}))),
});
export type CodeDeskAmbianceChoice = typeof CodeDeskAmbianceChoice.Type;

export const DEFAULT_CODEDESK_AMBIANCE_CHOICE: CodeDeskAmbianceChoice = Schema.decodeSync(
  CodeDeskAmbianceChoice,
)({});

/** A field dropped when missing or unreadable, never failing what holds it. */
const optionalTrait = <S extends Schema.Top>(schema: S) =>
  Schema.optionalKey(schema).pipe(Schema.catchDecoding(() => Effect.succeedNone));

/**
 * The user's pet at home. Ported from OpenSpace shared/pets.ts (MIT, see
 * apps/web/src/codedesk/NOTICE): `variant` is a cat's pattern, a dog's breed or a droid's model;
 * `colors` the fur and a cat's eyes over the species' own. Species and variant stay as stored, so
 * one only a later version draws survives a sync; the scene falls back.
 */
export const CodeDeskPet = Schema.Struct({
  species: Schema.NonEmptyString,
  variant: optionalTrait(Schema.NonEmptyString),
  name: optionalTrait(Schema.String),
  colors: optionalTrait(
    Schema.Struct({ fur: optionalTrait(HexColor), eyes: optionalTrait(HexColor) }),
  ),
});
export type CodeDeskPet = typeof CodeDeskPet.Type;

export const DEFAULT_CODEDESK_PET: CodeDeskPet = { species: "cat", variant: "plain" };
export const DEFAULT_CODEDESK_HOME = "studio";

/**
 * The CodeDesk profile, meant to sync between devices later. New fields must decode with a
 * default (`Schema.withDecodingDefault`) so an older profile still decodes as this version.
 */
export const CodeDeskProfile = Schema.Struct({
  version: Schema.Literal(1),
  crew: StoredCrew.pipe(Schema.withDecodingDefault(Effect.succeed([]))),
  /** "environmentId:threadId" → member id. */
  assignments: StoredAssignments.pipe(Schema.withDecodingDefault(Effect.succeed({}))),
  ambiance: trait(CodeDeskAmbianceChoice, DEFAULT_CODEDESK_AMBIANCE_CHOICE),
  /** "environmentId:projectId" of the pinned project rooms. */
  pinnedProjects: StoredKeys.pipe(Schema.withDecodingDefault(Effect.succeed([]))),
  /** `null`: no pet. */
  pet: trait(Schema.NullOr(CodeDeskPet), DEFAULT_CODEDESK_PET),
  /** The id of the home drawn; kept as stored like an ambiance id. */
  home: trait(Schema.NonEmptyString, DEFAULT_CODEDESK_HOME),
  /** Name tags show only on the character under the pointer. */
  hideNames: trait(Schema.Boolean, false),
  /** Free team members drop by the project rooms now and then. */
  officeLife: trait(Schema.Boolean, true),
  /** The rooms and the crew dress up for festivals and birthdays. */
  festivals: trait(Schema.Boolean, true),
});
export type CodeDeskProfile = typeof CodeDeskProfile.Type;

export const DEFAULT_CODEDESK_PROFILE: CodeDeskProfile = {
  version: 1,
  crew: [],
  assignments: {},
  ambiance: DEFAULT_CODEDESK_AMBIANCE_CHOICE,
  pinnedProjects: [],
  pet: DEFAULT_CODEDESK_PET,
  home: DEFAULT_CODEDESK_HOME,
  hideNames: false,
  officeLife: true,
  festivals: true,
};

const decodeCodeDeskProfile = Schema.decodeUnknownOption(CodeDeskProfile);

/**
 * A stored profile this version cannot read, such as one from a newer version: the settings keep
 * it as it is so saving them never overwrites it, and CodeDesk shows the default profile.
 */
const UnreadableCodeDeskProfile = Schema.Struct({ unreadable: Schema.Unknown });
type UnreadableCodeDeskProfile = typeof UnreadableCodeDeskProfile.Type;

const StoredCodeDeskProfileType = Schema.Union([
  Schema.toType(CodeDeskProfile),
  UnreadableCodeDeskProfile,
]);
export type StoredCodeDeskProfile = typeof StoredCodeDeskProfileType.Type;

export const isUnreadableCodeDeskProfile = (
  stored: StoredCodeDeskProfile,
): stored is UnreadableCodeDeskProfile => "unreadable" in stored;

export function decodeStoredCodeDeskProfile(input: unknown): StoredCodeDeskProfile {
  if (input === undefined || input === null) return DEFAULT_CODEDESK_PROFILE;
  return Option.getOrElse(decodeCodeDeskProfile(input), () => ({ unreadable: input }));
}

/** Any stored value decodes, so an unreadable profile cannot fail the settings that hold it. */
export const StoredCodeDeskProfile = Schema.Unknown.pipe(
  Schema.decodeTo(
    StoredCodeDeskProfileType,
    SchemaTransformation.transform({
      decode: decodeStoredCodeDeskProfile,
      encode: (stored): unknown =>
        isUnreadableCodeDeskProfile(stored) ? stored.unreadable : stored,
    }),
  ),
);
