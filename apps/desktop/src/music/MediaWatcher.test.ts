import { afterEach, assert, beforeEach, describe, it, vi } from "@effect/vitest";

import { fakeProcesses } from "./fakeWorkerProcess.ts";
import { MediaWatcher } from "./MediaWatcher.ts";

const settledWithin = async (promise: Promise<void>, ms: number) => {
  let done = false;
  void promise.then(() => (done = true));
  await vi.advanceTimersByTimeAsync(ms);
  return done;
};

describe("MediaWatcher", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("ends a wait as soon as the watcher signals a change", async () => {
    const { spawned, start } = fakeProcesses();
    const watcher = new MediaWatcher(start);
    const wait = watcher.next();
    assert.isFalse(await settledWithin(wait, 5_000));

    spawned[0]!.reply("changed\n");

    assert.isTrue(await settledWithin(wait, 0));
  });

  it("does not lose a change signaled between two waits", async () => {
    const { spawned, start } = fakeProcesses();
    const watcher = new MediaWatcher(start);
    const first = watcher.next();
    spawned[0]!.reply("changed\n");
    await first;
    spawned[0]!.reply("changed\n");

    assert.isTrue(await settledWithin(watcher.next(), 0));
  });

  it("stops the watcher once nobody waits, and starts it again for the next wait", async () => {
    const { spawned, start } = fakeProcesses();
    const watcher = new MediaWatcher(start, 1_000);
    const wait = watcher.next();
    spawned[0]!.reply("changed\n");
    await wait;
    await vi.advanceTimersByTimeAsync(1_000);
    assert.isTrue(spawned[0]!.killed);

    void watcher.next();
    assert.lengthOf(spawned, 2);
  });

  it("falls back to polling without respawning a watcher that died", async () => {
    const { spawned, start } = fakeProcesses();
    const watcher = new MediaWatcher(start);
    const wait = watcher.next();
    spawned[0]!.crash();
    await wait;

    const polled = watcher.next();
    assert.lengthOf(spawned, 1);
    assert.isTrue(await settledWithin(polled, 3_000));
  });
});
