// oxlint-disable effecttsgo/global-timers -- The worker owns its request deadline and idle timer at a child-process callback boundary outside any Effect fiber.

export interface MediaWorkerProcess {
  readonly stdin: {
    write(data: string): unknown;
    on(event: "error", listener: () => void): unknown;
  };
  readonly stdout: {
    setEncoding(encoding: "utf8"): unknown;
    on(event: "data", listener: (chunk: string) => void): unknown;
  };
  readonly stderr: { resume(): unknown };
  kill(): unknown;
  on(event: "error" | "exit", listener: () => void): unknown;
}

interface Job {
  readonly input: unknown;
  readonly resolve: (value: unknown) => void;
  readonly reject: (error: Error) => void;
}

const MAX_QUEUE = 8;
const MAX_RESPONSE_CHARS = 256 * 1024;

/**
 * One JSON request per line at a time over a lazily spawned, long-lived process that is killed after
 * an idle period. A request is never replayed after a crash or a timeout: it and every queued one fail.
 */
export class MediaWorker {
  private child: MediaWorkerProcess | null = null;
  private readonly jobs: Job[] = [];
  private active: Job | null = null;
  private buffer = "";
  private deadline: ReturnType<typeof setTimeout> | undefined;
  private idle: ReturnType<typeof setTimeout> | undefined;

  private readonly start: () => MediaWorkerProcess;
  private readonly timeoutMs: number;
  private readonly idleMs: number;

  constructor(start: () => MediaWorkerProcess, timeoutMs = 12_000, idleMs = 30_000) {
    this.start = start;
    this.timeoutMs = timeoutMs;
    this.idleMs = idleMs;
  }

  request(input: unknown): Promise<unknown> {
    if (this.jobs.length >= MAX_QUEUE) return Promise.reject(new Error("Media worker busy"));
    return new Promise((resolve, reject) => {
      this.jobs.push({ input, resolve, reject });
      this.pump();
    });
  }

  close(): void {
    this.fail(new Error("Media worker closed"));
  }

  private fail(error: Error): void {
    clearTimeout(this.deadline);
    clearTimeout(this.idle);
    const child = this.child;
    this.child = null;
    this.buffer = "";
    child?.kill();
    this.active?.reject(error);
    this.active = null;
    for (const job of this.jobs.splice(0)) job.reject(error);
  }

  private onData(child: MediaWorkerProcess, chunk: string): void {
    if (this.child !== child) return;
    this.buffer += chunk;
    if (this.buffer.length > MAX_RESPONSE_CHARS)
      return this.fail(new Error("Media response too large"));
    const end = this.buffer.indexOf("\n");
    if (end < 0) return;
    const line = this.buffer.slice(0, end);
    this.buffer = this.buffer.slice(end + 1);
    const job = this.active;
    let reply: { ok?: unknown; value?: unknown };
    try {
      reply = JSON.parse(line);
    } catch {
      return this.fail(new Error("Invalid media response"));
    }
    if (!job || typeof reply?.ok !== "boolean" || this.buffer.trim()) {
      return this.fail(new Error("Invalid media response"));
    }
    clearTimeout(this.deadline);
    this.active = null;
    if (reply.ok) job.resolve(reply.value);
    else job.reject(new Error("Media request failed"));
    this.idle = setTimeout(() => this.close(), this.idleMs);
    this.idle.unref?.();
    this.pump();
  }

  private pump(): void {
    if (this.active || this.jobs.length === 0) return;
    clearTimeout(this.idle);
    const job = this.jobs.shift()!;
    this.active = job;
    this.deadline = setTimeout(
      () => this.fail(new Error("Media worker timed out")),
      this.timeoutMs,
    );
    try {
      if (!this.child) {
        const child = this.start();
        this.child = child;
        child.stdout.setEncoding("utf8");
        child.stderr.resume();
        child.stdout.on("data", (chunk) => this.onData(child, chunk));
        const stopped = () => {
          if (this.child === child) this.fail(new Error("Media worker stopped"));
        };
        child.on("error", stopped);
        child.on("exit", stopped);
        child.stdin.on("error", stopped);
      }
      this.child.stdin.write(`${JSON.stringify(job.input)}\n`);
    } catch {
      this.fail(new Error("Unable to start media worker"));
    }
  }
}
