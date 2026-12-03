import { petSprite, PET_THUMB } from "../../art/pets-hd/sprite";
import type { PetChoice } from "../../art/pets-hd/species";

/** A pet sitting up, `scale` screen pixels per art pixel. */
export function PetPreview({ choice, scale }: { choice: PetChoice; scale: number }) {
  return (
    <canvas
      ref={(canvas) => {
        const context = canvas?.getContext("2d");
        if (!canvas || !context) return;
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.imageSmoothingEnabled = false;
        context.scale(scale, scale);
        context.drawImage(petSprite(choice, "sit", 0, false, false), -PET_THUMB.x, -PET_THUMB.y);
      }}
      width={PET_THUMB.width * scale}
      height={PET_THUMB.height * scale}
      className="shrink-0 [image-rendering:pixelated]"
      aria-hidden
    />
  );
}
