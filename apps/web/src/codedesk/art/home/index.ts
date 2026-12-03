import type { HomeDesign } from "./kit.ts";
import { studio } from "./studio.ts";

export const HOMES = { studio } as const satisfies Readonly<Record<string, HomeDesign>>;
export type HomeId = keyof typeof HOMES;
export const DEFAULT_HOME: HomeId = "studio";
