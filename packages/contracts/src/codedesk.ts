import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as SchemaTransformation from "effect/SchemaTransformation";

/** Which interface this device shows. Device data: never synced. */
export const CodeDeskMode = Schema.Literals(["classic", "codedesk"]);
export type CodeDeskMode = typeof CodeDeskMode.Type;

export const DEFAULT_CODEDESK_MODE: CodeDeskMode = "classic";

/**
 * The CodeDesk profile, meant to sync between devices later. New fields must decode with a
 * default (`Schema.withDecodingDefault`) so an older profile still decodes as this version.
 */
export const CodeDeskProfile = Schema.Struct({
  version: Schema.Literal(1),
});
export type CodeDeskProfile = typeof CodeDeskProfile.Type;

export const DEFAULT_CODEDESK_PROFILE: CodeDeskProfile = { version: 1 };

const decodeCodeDeskProfile = Schema.decodeUnknownOption(CodeDeskProfile);

export function migrateCodeDeskProfile(input: unknown): CodeDeskProfile {
  return Option.getOrElse(decodeCodeDeskProfile(input), () => DEFAULT_CODEDESK_PROFILE);
}

/** Any stored value decodes, so an unreadable profile cannot fail the settings that hold it. */
export const StoredCodeDeskProfile = Schema.Unknown.pipe(
  Schema.decodeTo(
    Schema.toType(CodeDeskProfile),
    SchemaTransformation.transform({
      decode: migrateCodeDeskProfile,
      encode: (profile): unknown => profile,
    }),
  ),
);
