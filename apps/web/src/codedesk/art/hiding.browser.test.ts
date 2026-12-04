import { describe, expect, it } from "vite-plus/test";

import { TILE_UNITS } from "../model/floor.ts";
import { LOUNGE_LAYOUT } from "../model/layouts.ts";
import { strangerLook } from "../model/look.ts";
import type { Character, Room } from "../model/office.ts";
import type { Actor } from "../scene/actors.ts";
import { AMBIANCES } from "./ambiances/index.ts";
import { cozyTimeOf } from "./light.ts";
import { paintBehind } from "./hiding.ts";
import { paintScene } from "./paintScene.ts";
import { roomArt } from "./roomArt.ts";

const SCREEN = [10, 200, 30];
const WALKER = [200, 20, 160];

it("leaves what moves on the furniture in front of a walker showing over them", () => {
  const canvas = document.createElement("canvas");
  canvas.width = 100;
  canvas.height = 100;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("no 2d context");
  // a screen lit this frame on a desk standing at (40..60, 30..40)
  context.fillStyle = `rgb(${SCREEN.join(",")})`;
  context.fillRect(40, 30, 20, 10);
  const desk = document.createElement("canvas");
  desk.width = 20;
  desk.height = 10;
  desk.getContext("2d")?.fillRect(0, 0, 20, 10);

  paintBehind(context, { x: 50, y: 50 }, { canvas: desk, x: 40, y: 30 }, (target) => {
    target.fillStyle = `rgb(${WALKER.join(",")})`;
    target.fillRect(44, 20, 12, 30);
  });

  const at = (x: number, y: number) =>
    Array.from(context.getImageData(x, y, 1, 1).data.slice(0, 3));
  expect(at(50, 35)).toEqual(SCREEN);
  expect(at(50, 45)).toEqual(WALKER);
  expect(at(50, 25)).toEqual(WALKER);
});

const NOW = Date.UTC(2026, 11, 4, 12);
const base = { slot: { x: 0, y: 0 }, lightsOn: true, overflow: 0 } as const;
const rooms: ReadonlyArray<readonly [string, (characters: Character[]) => Room]> = [
  ...Object.values(AMBIANCES).map(
    (design) =>
      [
        `the ${design.id} ambiance`,
        (characters: Character[]): Room => ({
          ...base,
          kind: "project",
          key: "p",
          layout: design.layout,
          label: "p",
          pinned: false,
          ambiance: design.id,
          characters,
        }),
      ] as const,
  ),
  [
    "the lounge",
    (characters) => ({ ...base, kind: "lounge", key: "lounge", layout: LOUNGE_LAYOUT, characters }),
  ],
];

describe.each(rooms)("%s", (_, roomWith) => {
  /** The room's pixels with `characters` in it, the one keyed "t" walking when `walking` is. */
  const shot = (characters: Character[], walking: boolean) => {
    const room = roomWith(characters);
    const art = roomArt(room, cozyTimeOf(new Date(NOW).getHours()), null);
    const canvas = document.createElement("canvas");
    canvas.width = art.back.width;
    canvas.height = art.back.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("no 2d context");
    const actors = new Map<string, Actor>();
    for (const character of walking ? characters : []) {
      const seat = room.layout.seats[character.seat];
      if (!seat) continue;
      actors.set(character.key, {
        key: character.key,
        roomKey: room.key,
        seat: character.seat,
        trip: null,
        character,
        stateSince: 0,
        leaving: false,
        via: null,
        path: [{ x: seat.u / TILE_UNITS, y: seat.v / TILE_UNITS }],
        x: seat.u / TILE_UNITS,
        y: seat.v / TILE_UNITS,
        direction: seat.direction,
        walked: 0,
      });
    }
    paintScene(context, {
      placed: [{ room, at: { x: 0, y: 0 } }],
      actors,
      hovered: null,
      selectedThreadKey: null,
      now: NOW,
      time: 0,
      reducedMotion: true,
      self: null,
      selfActor: null,
      pet: null,
      petWords: null,
      clockWords: null,
      call: { looks: [], speaking: 0 },
      labelOf: () => "",
      day: { festival: null, guests: new Set(), selfGuest: false },
      visitors: new Map(),
      hideNames: true,
    });
    return { art, pixels: context.getImageData(0, 0, canvas.width, canvas.height) };
  };

  // Hidden alike on their seat whether they walk onto it or sit there: no flip as they sit down.
  it("draws no one on a seat over what stands in front of that seat", () => {
    const empty = shot([], false);
    const seats = roomWith([]).layout.seats;
    seats.forEach((seat, index) => {
      const front = empty.art.frontOf(seat.u, seat.v);
      if (!front) return;
      const cut = front.canvas
        .getContext("2d", { willReadFrequently: true })
        ?.getImageData(0, 0, front.canvas.width, front.canvas.height);
      if (!cut) throw new Error("no cut pixels");
      const character: Character = {
        key: "t",
        projectKey: "p",
        title: "t",
        state: "idle",
        seat: index,
        look: strangerLook("t"),
      };
      for (const walking of [false, true]) {
        const { pixels } = shot([character], walking);
        const shown: string[] = [];
        for (let y = 0; y < cut.height; y++) {
          for (let x = 0; x < cut.width; x++) {
            if (cut.data[(y * cut.width + x) * 4 + 3] === 0) continue;
            const at = ((front.y + y) * pixels.width + front.x + x) * 4;
            for (let channel = 0; channel < 4; channel++) {
              if (pixels.data[at + channel] !== empty.pixels.data[at + channel]) {
                shown.push(`${front.x + x},${front.y + y}`);
                break;
              }
            }
          }
        }
        expect(shown, `seat ${index}, ${walking ? "walking" : "seated"}`).toEqual([]);
      }
    });
  });
});
