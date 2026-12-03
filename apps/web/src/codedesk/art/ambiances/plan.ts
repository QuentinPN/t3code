// Derived from OpenSpace src/room/cozy/ambiance/office.ts and decor.ts (MIT, see ../../NOTICE):
// the offices' plan every ambiance keeps, its desks, couch and door where they are, its own
// furniture standing round them.
import { PROJECT_LAYOUT, projectLayoutWith } from "../../model/layouts.ts";

const { couches, door } = PROJECT_LAYOUT;
const [couch] = couches;
if (!door || !couch) throw new Error("The offices' plan has a door and a couch.");
export const DOOR = door;
export const COUCH = couch;

/** The offices' plan with `furniture` of an ambiance's own standing on its floor. */
export const ambianceLayout = projectLayoutWith;

/** The middle of the floor, in front of the couch and clear of the desks: where a rug lies. */
export const RUG = { u0: 30, u1: 74, v0: 74, v1: 114 } as const;
