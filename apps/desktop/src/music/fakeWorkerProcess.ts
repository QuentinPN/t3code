import type { MediaWorkerProcess } from "./MediaWorker.ts";

export interface FakeWorkerProcess {
  readonly written: string[];
  killed: boolean;
  readonly reply: (chunk: string) => void;
  readonly crash: () => void;
}

/** Stands in for the PowerShell child: records what was written to it and plays back what a test says it printed. */
export function fakeProcesses() {
  const spawned: FakeWorkerProcess[] = [];
  const start = (): MediaWorkerProcess => {
    const listeners: Record<string, Array<(chunk?: string) => void>> = {};
    const on = (event: string, listener: (chunk?: string) => void) => {
      (listeners[event] ??= []).push(listener);
    };
    const process: FakeWorkerProcess = {
      written: [],
      killed: false,
      reply: (chunk) => listeners["data"]?.forEach((listener) => listener(chunk)),
      crash: () => listeners["exit"]?.forEach((listener) => listener()),
    };
    spawned.push(process);
    return {
      stdin: { write: (data) => process.written.push(data), on: () => undefined },
      stdout: {
        setEncoding: () => undefined,
        on: (_event, listener) => on("data", listener as (chunk?: string) => void),
      },
      stderr: { resume: () => undefined },
      kill: () => {
        process.killed = true;
      },
      on,
    };
  };
  return { spawned, start };
}
