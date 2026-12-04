/** The project this fork derives from. Pass it as a message value to keep it as written. */
export const UPSTREAM_PRODUCT_NAME = "T3 Code";

// German compounds hyphenate the name ("T3-Code-Server").
const UPSTREAM_NAME_IN_COPY = /T3[ -]Code/g;

declare global {
  // Read by the gt-i18n and react-core patches (pnpm-workspace.yaml) for every rendered message.
  var __GT_CONTENT_TRANSFORM__: ((content: unknown) => unknown) | undefined;
}

/**
 * Renames the product in GT message content: a string, a message tree or a catalog. Message
 * values (`${{ name }}`, `<Var>`) never reach it, so a name passed as a value stays as written.
 * Unchanged content keeps its identity, and trees are renamed once.
 */
export function createProductRename(productName: string): (content: unknown) => unknown {
  const renamed = new WeakMap<object, unknown>();
  const rename = (content: unknown): unknown => {
    if (typeof content === "string") {
      return content.includes("T3 Code") || content.includes("T3-Code")
        ? content.replace(UPSTREAM_NAME_IN_COPY, productName)
        : content;
    }
    if (typeof content !== "object" || content === null) return content;
    const cached = renamed.get(content);
    if (cached !== undefined) return cached;
    const entries = Object.entries(content);
    const next = entries.map(([key, value]) => [key, rename(value)] as const);
    const result = next.every(([, value], index) => value === entries[index]?.[1])
      ? content
      : Array.isArray(content)
        ? next.map(([, value]) => value)
        : Object.fromEntries(next);
    renamed.set(content, result);
    return result;
  };
  return rename;
}

/** Shows `productName` wherever the UI's own copy names the upstream product, in every locale. */
export function registerProductRename(productName: string): void {
  globalThis.__GT_CONTENT_TRANSFORM__ =
    productName === UPSTREAM_PRODUCT_NAME ? undefined : createProductRename(productName);
}
