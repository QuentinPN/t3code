import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "~/index.css";

import { ensureLocalApi } from "~/localApi";
import { render } from "../../../../test/render";
import { useToolbarLayout } from "../../data/deviceStore";
import { GAP, snapToGrid } from "../../model/magneticGrid";
import { ToolbarBlock } from "./ToolbarBlock";

/** A scene 800 by 600 with one movable block, placed as this device remembers. */
function Scene({ withSearch = false }: { withSearch?: boolean }) {
  const layout = useToolbarLayout();
  return (
    <div data-codedesk-stage="" style={{ position: "relative", width: 800, height: 600 }}>
      <ToolbarBlock id="radio" label="Radio" placement={layout.radio} stretchable>
        <div style={{ minWidth: 160, height: 36 }}>Radio block</div>
      </ToolbarBlock>
      {withSearch ? (
        <ToolbarBlock id="search" label="Search" placement={{ x: 0.5, y: 0.5, scale: 1 }}>
          <div style={{ width: 200, height: 36 }}>Search block</div>
        </ToolbarBlock>
      ) : null}
    </div>
  );
}

function forgetLayout() {
  return { [Symbol.dispose]: () => localStorage.removeItem("t3code:codedesk:toolbar-layout") };
}

const blockBox = (container: HTMLElement) =>
  container.querySelector<HTMLElement>("[data-toolbar-block]")!.getBoundingClientRect();

function drag(handle: HTMLElement, dx: number, dy: number) {
  const box = handle.getBoundingClientRect();
  const at = { clientX: box.left + 4, clientY: box.top + 4 };
  const pointer = { bubbles: true, button: 0, pointerId: 1 };
  handle.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, ...at }));
  window.dispatchEvent(
    new PointerEvent("pointermove", {
      ...pointer,
      clientX: at.clientX + dx,
      clientY: at.clientY + dy,
    }),
  );
  window.dispatchEvent(new PointerEvent("pointerup", pointer));
}

it("keeps a dragged block where it was dropped on this device", async () => {
  using _layout = forgetLayout();
  let moved: DOMRect;
  {
    await using screen = await render(<Scene />);
    const start = blockBox(screen.container);

    drag(screen.getByRole("button", { name: "Move Radio" }).element() as HTMLElement, 300, 200);

    await vi.waitFor(() =>
      expect(blockBox(screen.container).left - start.left).toBeCloseTo(snapToGrid(300)),
    );
    moved = blockBox(screen.container);
  }

  await using screen = await render(<Scene />);
  await vi.waitFor(() => expect(blockBox(screen.container).left).toBeCloseTo(moved.left));
  expect(blockBox(screen.container).top).toBeCloseTo(moved.top);
});

it("slides a block dropped on another beside it", async () => {
  using _layout = forgetLayout();
  await using screen = await render(<Scene withSearch />);
  const blocks = () =>
    [...screen.container.querySelectorAll("[data-toolbar-block]")].map((block) =>
      block.getBoundingClientRect(),
    );
  const [radio, search] = blocks();

  drag(
    screen.getByRole("button", { name: "Move Radio" }).element() as HTMLElement,
    search!.left - radio!.left + 10,
    search!.top - radio!.top,
  );

  await vi.waitFor(() => expect(blocks()[0]!.left).not.toBeCloseTo(radio!.left));
  const [dropped] = blocks();
  // Placed in percentages, a block laid flush lands a hair off.
  const room = GAP - 0.5;
  const clear =
    dropped!.right + room <= search!.left ||
    search!.right + room <= dropped!.left ||
    dropped!.bottom + room <= search!.top ||
    search!.bottom + room <= dropped!.top;
  expect(clear).toBe(true);
});

it("keeps a block dragged past the edge inside the scene", async () => {
  using _layout = forgetLayout();
  await using screen = await render(<Scene />);
  const scene = screen.container.firstElementChild!.getBoundingClientRect();

  drag(screen.getByRole("button", { name: "Move Radio" }).element() as HTMLElement, 5000, 5000);

  await vi.waitFor(() => expect(blockBox(screen.container).right).toBeCloseTo(scene.right));
  expect(blockBox(screen.container).bottom).toBeCloseTo(scene.bottom);
});

it("moves a block with the arrow keys and grows it with Shift", async () => {
  using _layout = forgetLayout();
  await using screen = await render(<Scene />);
  const start = blockBox(screen.container);
  (screen.getByRole("button", { name: "Move Radio" }).element() as HTMLElement).focus();

  await userEvent.keyboard("{ArrowRight}");
  await vi.waitFor(() => expect(blockBox(screen.container).left - start.left).toBeCloseTo(16));
  await userEvent.keyboard("{Shift>}{ArrowUp}{/Shift}");

  await vi.waitFor(() => expect(blockBox(screen.container).width).toBeCloseTo(start.width * 1.05));
});

it("widens a block from its right edge, keeps the width when moved, and narrows no further than its content", async () => {
  using _layout = forgetLayout();
  await using screen = await render(<Scene />);
  const start = blockBox(screen.container);
  const edge = screen.container.querySelector<HTMLElement>("[data-toolbar-block-stretch]")!;

  drag(edge, 200, 40);
  await vi.waitFor(() =>
    expect(blockBox(screen.container).right).toBeCloseTo(snapToGrid(start.right + 200)),
  );
  expect(blockBox(screen.container).height).toBeCloseTo(start.height);
  const widened = blockBox(screen.container).width;

  drag(screen.getByRole("button", { name: "Move Radio" }).element() as HTMLElement, 100, 100);
  await vi.waitFor(() => expect(blockBox(screen.container).top).not.toBeCloseTo(start.top));
  expect(blockBox(screen.container).width).toBeCloseTo(widened);

  drag(edge, -1000, 0);
  await vi.waitFor(() => expect(blockBox(screen.container).width).toBeCloseTo(start.width));
});

it("puts a widened block back at its own width, left edge kept, on a double-click of the edge", async () => {
  using _layout = forgetLayout();
  await using screen = await render(<Scene />);
  const start = blockBox(screen.container);
  const edge = screen.container.querySelector<HTMLElement>("[data-toolbar-block-stretch]")!;
  drag(edge, 200, 0);
  await vi.waitFor(() => expect(blockBox(screen.container).width).toBeGreaterThan(start.width));
  const widened = blockBox(screen.container);

  edge.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));

  await vi.waitFor(() => expect(blockBox(screen.container).width).toBeCloseTo(start.width));
  expect(blockBox(screen.container).left).toBeCloseTo(widened.left);
});

it("puts every block back in the row from the grip's menu", async () => {
  using _layout = forgetLayout();
  await using screen = await render(<Scene />);
  const start = blockBox(screen.container);
  const grip = screen.getByRole("button", { name: "Move Radio" }).element() as HTMLElement;
  drag(grip, 200, 100);
  await vi.waitFor(() => expect(blockBox(screen.container).left).not.toBeCloseTo(start.left));
  using _menu = vi.spyOn(ensureLocalApi().contextMenu, "show").mockResolvedValue("all");

  grip.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));

  await vi.waitFor(() => expect(blockBox(screen.container).left).toBeCloseTo(start.left));
  expect(blockBox(screen.container).top).toBeCloseTo(start.top);
});

it.each([
  { case: "unreadable", stored: "{not json" },
  { case: "out of range", stored: JSON.stringify({ radio: { x: 7, y: -1, scale: 9 } }) },
])("leaves the block in the row when the saved layout is $case", async ({ stored }) => {
  using _layout = forgetLayout();
  localStorage.setItem("t3code:codedesk:toolbar-layout", stored);
  await using screen = await render(<Scene />);

  await expect.element(screen.getByText("Radio block")).toBeVisible();
  expect(screen.container.querySelector("[data-toolbar-block]")?.hasAttribute("data-placed")).toBe(
    false,
  );
});

it("drops a cancelled drag without saving it", async () => {
  using _layout = forgetLayout();
  await using screen = await render(<Scene />);
  const start = blockBox(screen.container);
  const grip = screen.getByRole("button", { name: "Move Radio" }).element() as HTMLElement;
  const at = { clientX: start.left + 4, clientY: start.top + 4 };
  const pointer = { bubbles: true, button: 0, pointerId: 1 };
  grip.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, ...at }));
  window.dispatchEvent(
    new PointerEvent("pointermove", { ...pointer, clientX: at.clientX + 200, clientY: at.clientY }),
  );
  await vi.waitFor(() => expect(blockBox(screen.container).left).not.toBeCloseTo(start.left));

  window.dispatchEvent(new PointerEvent("pointercancel", pointer));

  await vi.waitFor(() => expect(blockBox(screen.container).left).toBeCloseTo(start.left));
  expect(localStorage.getItem("t3code:codedesk:toolbar-layout")).toBeNull();
});
