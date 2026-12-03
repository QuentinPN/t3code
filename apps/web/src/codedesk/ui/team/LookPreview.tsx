import type { Look } from "@t3tools/contracts";

import { paintCharacter } from "../../art/people";
import { ANCHOR, BOX } from "../../art/people-hd/kit";
import type { Direction } from "../../model/geometry";

// The whole sprite box of a standing person, hats included, its feet where the scene puts them.
const FEET = { x: ANCHOR.x - BOX.x0, y: ANCHOR.stand - BOX.y0 } as const;

function drawLook(context: CanvasRenderingContext2D, look: Look, direction: Direction) {
  paintCharacter(
    context,
    { look },
    {
      direction,
      posture: "stand",
      step: 0,
      gesture: "none",
      smiling: true,
      asleep: false,
      droop: 0,
      onDesk: false,
      blinking: false,
      breathing: false,
    },
    FEET,
  );
}

/** A look standing still, `scale` screen pixels per art pixel. */
export function LookPreview({
  look,
  scale,
  direction = "down-right",
  label,
}: {
  look: Look;
  scale: number;
  direction?: Direction;
  label?: string;
}) {
  return (
    <canvas
      ref={(canvas) => {
        const context = canvas?.getContext("2d");
        if (!canvas || !context) return;
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.imageSmoothingEnabled = false;
        context.scale(scale, scale);
        drawLook(context, look, direction);
      }}
      width={BOX.width * scale}
      height={BOX.height * scale}
      className="shrink-0 [image-rendering:pixelated]"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    />
  );
}
