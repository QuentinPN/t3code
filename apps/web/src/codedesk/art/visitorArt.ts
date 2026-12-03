// A team member dropping by (scene/visitors.ts): strolling in, standing by its host with a chat
// bubble now and then, its name tag under its feet.
import { TILE_UNITS } from "../model/floor.ts";
import { iso } from "../model/geometry.ts";
import type { Look } from "@t3tools/contracts";
import type { Visitor } from "../scene/visitors.ts";
import { bubbleCanvas, chatBubbleAt } from "./bubble.ts";
import { cozyDepth } from "./decor.ts";
import { paintNameTag } from "./nameTag.ts";
import {
  figureHeight,
  paintCharacter,
  paintOverHead,
  poseOf,
  standingPose,
  type Motion,
} from "./people.ts";

const feetOf = (visitor: Visitor) => iso(visitor.x * TILE_UNITS, visitor.y * TILE_UNITS);

function motionOf(visitor: Visitor, time: number, reducedMotion: boolean): Motion {
  return {
    direction: visitor.direction,
    walked: visitor.path.length > 0 ? visitor.walked : null,
    time,
    key: visitor.memberId,
    since: Number.NEGATIVE_INFINITY,
    reducedMotion,
  };
}

/** How deep a visitor stands among the room's pieces and people. */
export const visitorDepth = (visitor: Visitor) =>
  cozyDepth(visitor.x * TILE_UNITS, visitor.y * TILE_UNITS);

export function paintVisitor(
  context: CanvasRenderingContext2D,
  visitor: Visitor,
  look: Look,
  time: number,
  reducedMotion: boolean,
) {
  const motion = motionOf(visitor, time, reducedMotion);
  const pose = motion.walked === null ? standingPose(motion) : poseOf("idle", motion);
  paintCharacter(context, { look }, pose, feetOf(visitor));
}

export const paintVisitorTag = (context: CanvasRenderingContext2D, visitor: Visitor) =>
  paintNameTag(context, visitor.name, feetOf(visitor), false);

/** A visitor's chat bubble now and then, while it stays by its host. */
export function paintVisitorChat(
  context: CanvasRenderingContext2D,
  visitor: Visitor,
  look: Look,
  time: number,
  reducedMotion: boolean,
) {
  if (visitor.stage !== "stay") return;
  const chat = chatBubbleAt(visitor.memberId, time, reducedMotion);
  const feet = feetOf(visitor);
  paintOverHead(context, chat && bubbleCanvas(chat), feet, feet.y - figureHeight(look, "stand"));
}
