// The version users see. Bump it by hand for each release: the fork-release workflow reads this
// line for the release title and refuses a title already published. The internal app version
// (`<upstream>-fork.<run>`) stays what updaters, SSH pinning and version-skew checks compare.
const COD3DESK_VERSION = "1.2.1";

export function formatCod3DeskVersion(internalVersion: string) {
  // oxlint-disable-next-line t3code/no-untranslated-copy -- product name and version, not translatable
  return `Cod3Desk ${COD3DESK_VERSION} (${internalVersion})`;
}
