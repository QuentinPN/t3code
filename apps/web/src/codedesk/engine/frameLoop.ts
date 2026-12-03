// A bounded animation clock: one frame every FRAME_MS at most, and no timer at all while the scene
// is still, the page is hidden, or the owner reports itself off-screen. AGENTS.md forbids continuous
// repainting; this is the user-approved exception, so it only ticks while all of that holds.

/** About twelve frames a second, like OpenSpace and Forge: enough for pixel people to look alive. */
const FRAME_MS = 1000 / 12;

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

export interface FrameLoopOptions {
  readonly frameMs?: number;
  /** Advances the animation by `dtMs`; returns whether to keep ticking. */
  readonly step: (dtMs: number) => boolean;
  readonly draw: () => void;
  readonly environment?: FrameEnvironment;
}

export interface FrameLoop {
  /** Draws one frame soon; many calls before that frame draw once. */
  readonly invalidate: () => void;
  /** Draws soon and starts animating: `step` runs and a frame is drawn each tick until it returns false. */
  readonly wake: () => void;
  /** Whether the owner is on-screen. Off-screen, nothing is scheduled and pending work waits. */
  readonly setVisible: (visible: boolean) => void;
  readonly dispose: () => void;
}

export function createFrameLoop({
  frameMs = FRAME_MS,
  step,
  draw,
  environment = browserFrameEnvironment,
}: FrameLoopOptions): FrameLoop {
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
    if (animating) animating = step(Math.min(MAX_STEP_MS, now - lastStepAt));
    lastStepAt = now;
    lastFrameAt = now;
    drawPending = false;
    draw();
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
