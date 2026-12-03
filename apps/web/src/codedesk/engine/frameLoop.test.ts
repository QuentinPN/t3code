import { describe, expect, it } from "vite-plus/test";

import { createFrameLoop, type FrameEnvironment, type FrameStep } from "./frameLoop";

function fakeEnvironment() {
  let time = 0;
  let hidden = false;
  let nextHandle = 1;
  const timers = new Map<number, { at: number; callback: () => void }>();
  const visibilityListeners = new Set<() => void>();
  const environment: FrameEnvironment = {
    now: () => time,
    setTimer: (callback, delayMs) => {
      const handle = nextHandle++;
      timers.set(handle, { at: time + delayMs, callback });
      return handle;
    },
    clearTimer: (handle) => timers.delete(handle as number),
    isPageHidden: () => hidden,
    onPageVisibilityChange: (listener) => {
      visibilityListeners.add(listener);
      return () => visibilityListeners.delete(listener);
    },
  };
  return {
    environment,
    pendingTimers: () => timers.size,
    /** Moves the clock forward, firing every timer that falls due on the way, in order. */
    advance(ms: number) {
      const end = time + ms;
      for (;;) {
        const due = [...timers.entries()]
          .filter(([, timer]) => timer.at <= end)
          .toSorted(([, a], [, b]) => a.at - b.at)[0];
        if (!due) break;
        timers.delete(due[0]);
        time = due[1].at;
        due[1].callback();
      }
      time = end;
    },
    setPageHidden(next: boolean) {
      hidden = next;
      for (const listener of visibilityListeners) listener();
    },
  };
}

function setup(options: { fps?: number; stillMoving?: () => FrameStep } = {}) {
  const clock = fakeEnvironment();
  const steps: number[] = [];
  let draws = 0;
  const loop = createFrameLoop({
    ...(options.fps === undefined ? {} : { fps: options.fps }),
    environment: clock.environment,
    step: (dtMs) => {
      steps.push(dtMs);
      return options.stillMoving?.() ?? false;
    },
    draw: () => {
      draws += 1;
    },
  });
  return { clock, loop, steps, draws: () => draws };
}

describe("createFrameLoop", () => {
  it("schedules nothing until something asks for a frame", () => {
    const { clock, draws } = setup();
    clock.advance(10_000);
    expect(clock.pendingTimers()).toBe(0);
    expect(draws()).toBe(0);
  });

  it("draws once for any number of invalidations before the frame", () => {
    const { clock, loop, steps, draws } = setup();
    loop.invalidate();
    loop.invalidate();
    loop.invalidate();
    clock.advance(1000);
    expect(draws()).toBe(1);
    expect(steps).toEqual([]);
    expect(clock.pendingTimers()).toBe(0);
  });

  it("stops scheduling after the frame in which step reports nothing moves", () => {
    let frames = 0;
    const { clock, loop, draws } = setup({ stillMoving: () => ++frames < 3 });
    loop.wake();
    clock.advance(10_000);
    expect(draws()).toBe(3);
    expect(clock.pendingTimers()).toBe(0);
  });

  it("never exceeds the fps budget while animating", () => {
    const { clock, loop, draws } = setup({ fps: 10, stillMoving: () => true });
    loop.wake();
    clock.advance(999);
    expect(draws()).toBe(10);
  });

  it("keeps stepping but draws only the frames a step marks dirty", () => {
    let frames = 0;
    const { clock, loop, steps, draws } = setup({
      fps: 15,
      stillMoving: () => ({ animating: true, dirty: ++frames % 5 === 0 }),
    });
    loop.wake();
    clock.advance(990);
    expect(steps).toHaveLength(15);
    // The first frame after a wake always draws, then every fifth.
    expect(draws()).toBe(1 + 3);
  });

  it("hands step the time since the previous frame", () => {
    const { clock, loop, steps } = setup({ fps: 10, stillMoving: () => true });
    loop.wake();
    clock.advance(250);
    expect(steps).toEqual([0, 100, 100]);
  });

  it("does not draw while the page is hidden, then resumes where it left off", () => {
    const { clock, loop, steps, draws } = setup({ fps: 10, stillMoving: () => true });
    loop.wake();
    clock.advance(250);
    clock.setPageHidden(true);
    const drawnBeforeHide = draws();
    clock.advance(60_000);
    expect(draws()).toBe(drawnBeforeHide);
    expect(clock.pendingTimers()).toBe(0);

    clock.setPageHidden(false);
    clock.advance(100);
    expect(draws()).toBeGreaterThan(drawnBeforeHide);
    // The minute spent hidden is not animation time.
    expect(Math.max(...steps)).toBeLessThanOrEqual(100);
  });

  it("holds an invalidation made off-screen until the owner is visible again", () => {
    const { clock, loop, draws } = setup();
    loop.setVisible(false);
    loop.invalidate();
    clock.advance(5000);
    expect(draws()).toBe(0);

    loop.setVisible(true);
    clock.advance(1000);
    expect(draws()).toBe(1);
  });

  it("schedules nothing after dispose", () => {
    const { clock, loop, draws } = setup({ stillMoving: () => true });
    loop.wake();
    clock.advance(100);
    loop.dispose();
    const drawn = draws();
    loop.wake();
    loop.invalidate();
    clock.advance(10_000);
    expect(draws()).toBe(drawn);
    expect(clock.pendingTimers()).toBe(0);
  });
});
