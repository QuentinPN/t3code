import { afterEach, assert, beforeEach, describe, it, vi } from "@effect/vitest";

import { fakeProcesses } from "./fakeWorkerProcess.ts";
import { MediaWorker } from "./MediaWorker.ts";

describe("MediaWorker", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("never replays a command that was in flight when the worker crashed", async () => {
    const { spawned, start } = fakeProcesses();
    const worker = new MediaWorker(start);
    const rejected = Promise.allSettled([
      worker.request({ action: "next" }),
      worker.request({ action: "toggle" }),
    ]);
    spawned[0]!.crash();

    assert.deepEqual(
      (await rejected).map((outcome) => outcome.status),
      ["rejected", "rejected"],
    );
    assert.isTrue(spawned[0]!.killed);

    const next = worker.request({ kind: "sessions" });
    assert.lengthOf(spawned, 2);
    assert.deepEqual(spawned[1]!.written, ['{"kind":"sessions"}\n']);
    spawned[1]!.reply('{"ok":true,"value":["Spotify.exe"]}\n');
    assert.deepEqual(await next, ["Spotify.exe"]);
  });

  it("fails a request that gets no answer in time and drops the stuck worker", async () => {
    const { spawned, start } = fakeProcesses();
    const worker = new MediaWorker(start, 1_000);
    const settled = worker.request({ action: "next" }).then(
      () => "resolved",
      () => "rejected",
    );
    await vi.advanceTimersByTimeAsync(1_000);

    assert.equal(await settled, "rejected");
    assert.isTrue(spawned[0]!.killed);
  });

  it("answers queued requests in order over one process", async () => {
    const { spawned, start } = fakeProcesses();
    const worker = new MediaWorker(start);
    const first = worker.request("a");
    const second = worker.request("b");
    assert.deepEqual(spawned[0]!.written, ['"a"\n']);
    spawned[0]!.reply('{"ok":true,"value":1}\n');
    assert.equal(await first, 1);
    assert.deepEqual(spawned[0]!.written, ['"a"\n', '"b"\n']);
    spawned[0]!.reply('{"ok":true,"value":2}\n');
    assert.equal(await second, 2);
    assert.lengthOf(spawned, 1);
  });

  it("kills the worker once it has been idle, and spawns a fresh one afterwards", async () => {
    const { spawned, start } = fakeProcesses();
    const worker = new MediaWorker(start, 12_000, 30_000);
    const first = worker.request("a");
    spawned[0]!.reply('{"ok":true,"value":null}\n');
    await first;
    await vi.advanceTimersByTimeAsync(30_000);
    assert.isTrue(spawned[0]!.killed);

    void worker.request("b");
    assert.lengthOf(spawned, 2);
  });
});
