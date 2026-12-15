/**
 * TakeSync's contract (tests/helpers/take-contract.js), run against the Demo half (s/take-sync-demo.js) through the
 * real queue (s/take-sync-queue.js), plus the queue's own behaviour that no half decides: with no live half present
 * nothing is sent and nothing throws, and a device whose own store fails still sends. The live half runs the same
 * suite over the real handler when it lands.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'vm';
import { STUDENT, describeTakeContract } from './helpers/take-contract.js';

const load = file => runInThisContext(appSource(file), { filename: file });
['s/take-sync-device.js', 's/take-sync-queue.js', 's/take-sync.js', 's/take-sync-demo.js'].forEach(load);

const D = () => window.TakeSyncDemo;
const dev = () => window.TakeSyncDevice;

function demoHarness() {
  D().sim.reset();
  const store = dev().memoryStore();
  let devices = 0;
  const mk = (student, st, deviceId) => window.TakeSyncMake({ demo: true, store: st, student, deviceId });
  const sync = mk(STUDENT, store, 'device-1');
  return {
    sync,
    reopen: student => mk(student || STUDENT, store, 'device-1'),
    // The server's copy is shared; this device's store and id are its own. The same student unless another is named.
    other: student => mk(student || STUDENT, dev().memoryStore(), 'device-other-' + ++devices),
    otherDevice: () => D().sim.secondDevice(STUDENT),
    network: on => D().sim.network(on),
    expireLinks: () => D().sim.expireLinks(),
    server: D().server,
    deviceKeys: () => sync.device.keys(),
    advance: ms => vi.advanceTimersByTimeAsync(ms),
  };
}

describeTakeContract('Demo half', demoHarness);

describe('TakeSync without a live half, or with a device store that fails', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    D().sim.reset();
  });
  afterEach(() => vi.useRealTimers());

  it('signed in with no live half: push queues, nothing is sent, nothing throws', async () => {
    const sync = window.TakeSyncMake({ demo: false, store: dev().memoryStore(), student: STUDENT });
    expect(window.TakeSyncLive).toBeUndefined();
    const take = sync.begin('w', { mime: 'audio/webm' });
    expect(() => sync.push(take, 0, new Blob(['a']), 1000)).not.toThrow();
    await vi.advanceTimersByTimeAsync(120000);
    expect(sync.status(take)).toMatchObject({ queued: 1, sent: 0, started: false });
    expect(D().server.puts()).toEqual([]);
    expect(await sync.unfinished('w')).toBe(null);
    expect(await sync.recover('w')).toBe(null);
  });

  it('a live half that arrives later gets what was queued, once kicked', async () => {
    const sync = window.TakeSyncMake({ demo: false, store: dev().memoryStore(), student: STUDENT });
    const take = sync.begin('w', { mime: 'audio/webm' });
    sync.push(take, 0, new Blob(['a']), 1000);
    window.TakeSyncLive = D().half;
    try {
      sync.kick();
      await vi.advanceTimersByTimeAsync(0);
      expect(D().server.pieces('w', STUDENT)).toEqual([0]);
    } finally {
      delete window.TakeSyncLive;
    }
  });

  it('a device store that throws or is missing does not stop the sending', async () => {
    const broken = {
      put: () => Promise.reject(new Error('x')),
      pieces: () => Promise.reject(new Error('x')),
      clear: () => {
        throw new Error('x');
      },
      keys: () => Promise.reject(new Error('x')),
    };
    for (const store of [broken, null]) {
      D().sim.reset();
      const sync = window.TakeSyncMake({ demo: true, store, student: STUDENT });
      const take = sync.begin('w', { mime: 'audio/webm' });
      sync.push(take, 0, new Blob(['a']), 1000);
      await vi.advanceTimersByTimeAsync(0);
      expect(D().server.pieces('w', STUDENT)).toEqual([0]);
      expect(await sync.carry()).toEqual({ queued: 0, wiped: 0 });
    }
  });

  it('a different student signing in stops the old one’s sending', async () => {
    const sync = window.TakeSyncMake({ demo: true, store: dev().memoryStore(), student: STUDENT });
    const take = sync.begin('w', { mime: 'audio/webm' });
    D().sim.network(false);
    sync.push(take, 0, new Blob(['a']), 1000);
    await vi.advanceTimersByTimeAsync(0);
    sync.as('stu-2');
    D().sim.network(true);
    await vi.advanceTimersByTimeAsync(120000);
    expect(D().server.pieces('w', STUDENT)).toEqual([]);
    expect(sync.status(take).queued).toBe(0);
  });

  it('a slow device store never leaves behind a piece the server already has', async () => {
    const real = dev().memoryStore();
    const slow = { ...real, put: (...a) => new Promise(r => setTimeout(() => r(real.put(...a)), 500)) };
    const sync = window.TakeSyncMake({ demo: true, store: slow, student: STUDENT });
    const take = sync.begin('w', { mime: 'audio/webm' });
    sync.push(take, 0, new Blob(['a']), 1000);
    await vi.advanceTimersByTimeAsync(2000);
    expect(D().server.pieces('w', STUDENT)).toEqual([0]);
    expect(await sync.device.keys()).toEqual([]);
  });
});
