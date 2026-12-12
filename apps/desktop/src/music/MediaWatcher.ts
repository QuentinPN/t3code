// oxlint-disable effecttsgo/global-timers -- The watcher owns its wait and idle timers at a child-process callback boundary outside any Effect fiber.
import type { MediaWorkerProcess } from "./MediaWorker.ts";

/** Without a watcher, a wait is a plain poll interval. */
const POLL_MS = 3_000;
/** With one, a change ends the wait; the timeout only bounds a missed signal. */
const WATCH_MS = 20_000;

/**
 * Waits for the next change a long-lived watcher process signals (one line per change). The process runs
 * only while someone waits, and a watcher that dies on its own is not respawned: waits fall back to polling.
 */
export class MediaWatcher {
  private child: MediaWorkerProcess | null = null;
  private broken = false;
  // A change signaled while nobody waited ends the next wait at once.
  private missed = false;
  private readonly waiters = new Set<() => void>();
  private idle: ReturnType<typeof setTimeout> | undefined;

  private readonly start: () => MediaWorkerProcess;
  private readonly idleMs: number;

  constructor(start: () => MediaWorkerProcess, idleMs = 10_000) {
    this.start = start;
    this.idleMs = idleMs;
  }

  next(): Promise<void> {
    clearTimeout(this.idle);
    if (this.missed) {
      this.missed = false;
      return Promise.resolve();
    }
    this.spawn();
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.waiters.delete(done);
        if (this.waiters.size === 0 && this.child) {
          this.idle = setTimeout(() => this.stop(), this.idleMs);
          this.idle.unref?.();
        }
        resolve();
      };
      const timer = setTimeout(done, this.child ? WATCH_MS : POLL_MS);
      this.waiters.add(done);
    });
  }

  close(): void {
    this.stop();
    this.wakeAll();
  }

  private stop(): void {
    clearTimeout(this.idle);
    const child = this.child;
    this.child = null;
    this.missed = false;
    child?.kill();
  }

  // Each waiter removes only itself, which a Set iteration tolerates.
  private wakeAll(): void {
    for (const done of this.waiters) done();
  }

  private changed(): void {
    if (this.waiters.size === 0) this.missed = true;
    this.wakeAll();
  }

  private spawn(): void {
    if (this.child || this.broken) return;
    try {
      const child = this.start();
      this.child = child;
      child.stdout.setEncoding("utf8");
      child.stderr.resume();
      child.stdout.on("data", (chunk) => {
        if (this.child === child && chunk.includes("\n")) this.changed();
      });
      const died = () => {
        if (this.child !== child) return;
        this.child = null;
        this.broken = true;
        this.wakeAll();
      };
      child.on("error", died);
      child.on("exit", died);
      child.stdin.on("error", () => undefined);
    } catch {
      this.broken = true;
    }
  }
}
