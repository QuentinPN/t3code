// Derived from OpenSpace src/i18n/en/room.ts (MIT, see ../NOTICE): what each pet says when it is
// cuddled or now and then by itself. A cat meows, a dog barks, the rubber duck listens to your bug
// and Rocky speaks in chords. Rendered through `useMessages()` where the scene paints them.
import { msg } from "gt-react";

import type { PetChoice } from "../art/pets-hd/species.ts";

export const PET_LINES: Readonly<Record<PetChoice["kind"], readonly string[]>> = {
  droid: [msg("Beep!"), msg("Beep-boop!"), msg("Bwee-oop?"), msg("Brrrip!"), msg("Beep beep.")],
  cat: [msg("Meow!"), msg("Purrr…"), msg("Meow?"), msg("Mrrow!")],
  dog: [msg("Woof woof!"), msg("Arf!"), msg("Woof?"), msg("Woof woof woof!")],
  duck: [msg("Quack quack!"), msg("Quack?"), msg("Quack."), msg("Quack quack quack!")],
  capybara: [msg("Chill."), msg("Mmh."), msg("Zen."), msg("…")],
  axolotl: [msg("Blub!"), msg("Bloop."), msg("Blub blub?")],
  rocky: [
    msg("♫ Amaze! Amaze! Amaze!"),
    msg("♫ Fist my bump."),
    msg("♫ Good good good."),
    msg("♫ Happy happy happy!"),
    msg("♫ You are friend, question?"),
  ],
  clawd: [
    msg("You’re absolutely right!"),
    msg("Great question!"),
    msg("Excellent idea!"),
    msg("✻ Baking…"),
    msg("✻ Mulling…"),
    msg("✻ Steeping…"),
    msg("✻ Polishing…"),
  ],
  fox: [msg("Yip!"), msg("Kyah!"), msg("Yip yip?"), msg("Awooo!")],
  redPanda: [msg("Squee!"), msg("Sniff sniff."), msg("Mmh?"), msg("Squee squee!")],
  rabbit: [msg("Sniff sniff."), msg("Nibble nibble…"), msg("Hop!"), msg("A carrot?")],
  hedgehog: [msg("Sniff sniff."), msg("Hrrf!"), msg("Pfff."), msg("Sniff?")],
  owl: [msg("Hoo hoo!"), msg("Hoo?"), msg("Hooo…"), msg("Hoo hoo hoo!")],
  parrot: [msg("Pretty bird!"), msg("Commit! Commit!"), msg("Squawk!"), msg("Hello! Hello!")],
  penguin: [msg("Honk!"), msg("Brrr."), msg("Honk honk?"), msg("Wheee!")],
  turtle: [msg("Slowly…"), msg("Mmh."), msg("Slow and steady."), msg("…")],
  crab: [msg("Clack clack!"), msg("Clack?"), msg("Snip snip."), msg("Pinch!")],
  octopus: [msg("Blop!"), msg("Eight arms, zero bugs."), msg("Glub?"), msg("Splash!")],
  firefly: [msg("Bzzz…"), msg("Bzz?"), msg("✧ Bzzz ✧"), msg("Zzz… bzz.")],
  ghostCat: [msg("Boo… meow."), msg("Meeooow…"), msg("Ooooh!"), msg("Meow?")],
  manekiNeko: [
    msg("Welcome!"),
    msg("Meow! Good fortune!"),
    msg("Good luck to you!"),
    msg("Maneki maneki!"),
  ],
  robotDog: [msg("Beep boop!"), msg("Woof.exe"), msg("Beep?"), msg("Battery: 100%")],
  alien: [msg("Zorg beep!"), msg("I come in peace."), msg("Zorg?"), msg("Phone… home.")],
  dragon: [msg("Rawr!"), msg("Grrr…"), msg("Fshhh!"), msg("Rawr?")],
  slime: [msg("Splotch!"), msg("Gloop."), msg("Plop?"), msg("Squish!")],
  golem: [msg("Golem… help."), msg("Hmmm."), msg("Golem… happy."), msg("Rrrumble.")],
};

/** The `line`th of a pet's lines, counting round. */
export function petLine(kind: PetChoice["kind"], line: number): string {
  const lines = PET_LINES[kind];
  return lines[line % lines.length] ?? "";
}
