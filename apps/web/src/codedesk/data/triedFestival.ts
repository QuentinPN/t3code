import type { Festival } from "../model/festivals";
import { sessionValue } from "./sessionValue";

export const { use: useTriedFestival, set: tryFestival } = sessionValue<Festival>();
