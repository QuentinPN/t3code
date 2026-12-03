// A bounded animation clock: at most `fps` frames a second, and no timer at all while nothing moves,
// the page is hidden, or the owner reports itself off-screen. AGENTS.md forbids continuous repainting;
// this is the user-approved exception, so the loop must stay idle by default.

/** Largest step handed to `step`, so a stalled tab does not teleport everything on return. */
const MAX_STEP_MS = 100;

export interface FrameEnvironment {
  readonly now: () => number;
  readonly setTimer: (callback: () => void, delayMs: number) => unknown;
  readonly clearTimer: (handle: unknown) => void;
  readonly isPageHidden: () => boolean;
  /** Calls `listener` whenever the page is hidden or shown; returns the unsubscribe. */
  readonly onPageVisibilityChange: (listener: () => void) => () => void;
}

const browserFrameEnvironment: FrameEnvironment = {
  now: () => performance.now(),
  setTimer: (callback, delayMs) => window.setTimeout(callback, delayMs),
  clearTimer: (handle) => window.clearTimeout(handle as number),
  isPageHidden: () => document.hidden,
  onPageVisibilityChange: (listener) => {
    document.addEventListener("visibilitychange", listener);
    return () => document.removeEventListener("visibilitychange", listener);
  },
};

/**
 * What a step reports: whether anything still moves, and whether this frame shows anything new (a
 * moving scene can hold the same picture for several frames). A plain boolean is both.
 */
export type FrameStep = boolean | { readonly animating: boolean; readonly dirty: boolean };

export interface FrameLoopOptions {
  readonly fps?: number;
  /** Advances the animation by `dtMs`. */
  readonly step: (dtMs: number) => FrameStep;
  readonly draw: () => void;
  readonly environment?: FrameEnvironment;
}

export interface FrameLoop {
  /** Draws one frame soon; many calls before that frame draw once. */
  readonly invalidate: () => void;
  /** Draws soon and starts animating: `step` runs each frame until it reports nothing moves. */
  readonly wake: () => void;
  /** Whether the owner is on-screen. Off-screen, nothing is scheduled and pending work waits. */
  readonly setVisible: (visible: boolean) => void;
  readonly dispose: () => void;
}

export function createFrameLoop({
  fps = 15,
  step,
  draw,
  environment = browserFrameEnvironment,
}: FrameLoopOptions): FrameLoop {
  const frameMs = 1000 / fps;
  let animating = false;
  let drawPending = false;
  let visible = true;
  let disposed = false;
  let timer: unknown = null;
  let lastFrameAt = -Infinity;
  let lastStepAt = environment.now();

  const running = () => !disposed && visible && !environment.isPageHidden();

  const schedule = () => {
    if (timer !== null || !running() || !(animating || drawPending)) return;
    const delay = Math.max(0, lastFrameAt + frameMs - environment.now());
    timer = environment.setTimer(frame, delay);
  };

  const cancel = () => {
    if (timer === null) return;
    environment.clearTimer(timer);
    timer = null;
  };

  function frame() {
    timer = null;
    if (!running()) return;
    const now = environment.now();
    let dirty = drawPending;
    if (animating) {
      const result = step(Math.min(MAX_STEP_MS, now - lastStepAt));
      animating = typeof result === "boolean" ? result : result.animating;
      dirty ||= typeof result === "boolean" || result.dirty;
    }
    lastStepAt = now;
    lastFrameAt = now;
    drawPending = false;
    if (dirty) draw();
    schedule();
  }

  // Time spent idle or hidden is not animation time: the next step starts from a fresh clock.
  const resume = () => {
    lastStepAt = environment.now();
    schedule();
  };

  const stopListening = environment.onPageVisibilityChange(() => {
    if (environment.isPageHidden()) cancel();
    else resume();
  });

  return {
    invalidate() {
      drawPending = true;
      schedule();
    },
    wake() {
      if (!animating) lastStepAt = environment.now();
      animating = true;
      drawPending = true;
      schedule();
    },
    setVisible(next) {
      if (visible === next) return;
      visible = next;
      if (next) resume();
      else cancel();
    },
    dispose() {
      disposed = true;
      cancel();
      stopListening();
    },
  };
}
