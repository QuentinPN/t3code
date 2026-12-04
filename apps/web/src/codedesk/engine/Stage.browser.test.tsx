import { expect, it, vi } from "vite-plus/test";

import "~/index.css";

import { render } from "../../../test/render";
import type { Point } from "./camera";
import { Stage, type StageProps } from "./Stage";
import { useCamera } from "./useCamera";

const WORLD = { width: 100, height: 50 };

function container() {
  const element = document.createElement("div");
  element.style.width = "400px";
  element.style.height = "300px";
  return element;
}

function Scene({
  cameraKey,
  onClick,
  paint = () => {},
}: {
  cameraKey: string;
  onClick: (point: Point) => void;
  paint?: StageProps["paint"];
}) {
  const camera = useCamera(cameraKey);
  return (
    <Stage
      label="scene"
      world={WORLD}
      camera={camera}
      paint={paint}
      onClick={(point) => onClick(point)}
    />
  );
}

function screenPointOf(canvas: HTMLElement, canvasPoint: Point) {
  const box = canvas.getBoundingClientRect();
  return { clientX: box.left + canvasPoint.x, clientY: box.top + canvasPoint.y };
}

function click(canvas: HTMLElement, canvasPoint: Point) {
  canvas.dispatchEvent(
    new MouseEvent("click", { ...screenPointOf(canvas, canvasPoint), bubbles: true }),
  );
}

function ctrlWheel(canvas: HTMLElement, canvasPoint: Point, deltaY: number) {
  canvas.dispatchEvent(
    new WheelEvent("wheel", {
      ...screenPointOf(canvas, canvasPoint),
      deltaY,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    }),
  );
}

it("reports clicks in world coordinates and sizes the canvas to its container", async () => {
  const onClick = vi.fn();
  const paint = vi.fn();
  // The stage reads no route; a router would only add noise.
  await using screen = await render(<Scene cameraKey="click" onClick={onClick} paint={paint} />, {
    container: container(),
    router: false,
  });
  const canvas = screen.getByRole("img").element() as HTMLCanvasElement;
  expect(canvas.width).toBe(Math.round(400 * window.devicePixelRatio));
  await vi.waitFor(() => expect(paint).toHaveBeenCalled());

  // 100x50 fits a 400x300 container at 4 CSS px per unit, centered vertically.
  click(canvas, { x: 200, y: 150 });
  expect(onClick).toHaveBeenCalledOnce();
  const [point] = onClick.mock.calls[0] as [Point];
  expect(point.x).toBeCloseTo(50, 1);
  expect(point.y).toBeCloseTo(25, 1);
});

it("zooms around the pointer with Ctrl+wheel and remembers the camera for the key", async () => {
  const key = "zoom";
  window.localStorage.removeItem("t3code:codedesk:cameras");
  const onClick = vi.fn<(point: Point) => void>();
  const pointer = { x: 120, y: 90 };

  await using first = await render(<Scene cameraKey={key} onClick={onClick} />, {
    container: container(),
    router: false,
  });
  const firstCanvas = first.getByRole("img").element() as HTMLCanvasElement;
  click(firstCanvas, pointer);
  const before = onClick.mock.lastCall![0];

  ctrlWheel(firstCanvas, pointer, -300);
  click(firstCanvas, pointer);
  const zoomed = onClick.mock.lastCall![0];
  expect(zoomed.x).toBeCloseTo(before.x, 0);
  expect(zoomed.y).toBeCloseTo(before.y, 0);
  // Zoomed in: a point 40 CSS px to the right is now fewer world units away than before.
  click(firstCanvas, { x: pointer.x + 40, y: pointer.y });
  expect(onClick.mock.lastCall![0].x - zoomed.x).toBeLessThan(40 / 4);

  await first.unmount();
  await using second = await render(<Scene cameraKey={key} onClick={onClick} />, {
    container: container(),
    router: false,
  });
  const secondCanvas = second.getByRole("img").element() as HTMLCanvasElement;
  click(secondCanvas, { x: pointer.x + 40, y: pointer.y });
  expect(onClick.mock.lastCall![0].x - zoomed.x).toBeLessThan(40 / 4);
});

it("repaints in the same task as a resize so the cleared canvas is never shown", async () => {
  const paint = vi.fn((ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = "#f00";
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  });
  const host = container();
  await using screen = await render(<Scene cameraKey="resize" onClick={vi.fn()} paint={paint} />, {
    container: host,
    router: false,
  });
  const canvas = screen.getByRole("img").element() as HTMLCanvasElement;
  await vi.waitFor(() => expect(paint).toHaveBeenCalled());

  host.style.width = "200px";
  window.dispatchEvent(new Event("resize"));

  expect(canvas.width).toBe(Math.round(200 * window.devicePixelRatio));
  const center = canvas.getContext("2d")!.getImageData(canvas.width / 2, canvas.height / 2, 1, 1);
  expect(center.data[3]).toBe(255);
});
