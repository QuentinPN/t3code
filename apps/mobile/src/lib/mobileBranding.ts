/** The name the app shows for itself. Native display names live in app.config.ts. */
export const PRODUCT_NAME = "Cod3Desk";

export type MobileStageLabel = "Beta" | "Dev" | "Nightly";

export function resolveMobileStageLabel(appVariant: unknown): MobileStageLabel {
  if (appVariant === "development") return "Dev";
  if (appVariant === "preview") return "Nightly";
  return "Beta";
}
