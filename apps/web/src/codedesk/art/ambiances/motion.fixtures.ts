/**
 * Frames over a whole bird trip of a window's sky (paintSkyLife, 480 frames), closer together than
 * a bird takes to cross the narrowest glass: a cloud drifts, a star twinkles, a bird crosses.
 */
export const LIVING_FRAMES: readonly number[] = Array.from({ length: 60 }, (_, index) => index * 8);
