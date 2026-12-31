/**
 * ScanLabelRead's worker side (shared/scan-label-read.ts, issue 1881), with a stand-in Worker: answers
 * go back to the read that asked by id, never by the order they arrive; a worker that cannot start or
 * stops leaves every page it held to the page's own thread, with the same answer; a stopped read ends
 * the worker's work and the pages after it go to a fresh worker, in order. That the real worker answers
 * exactly as before is e2e/scan-label-worker.spec.js.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';
import { resolve as resolvePath } from 'path';
import { runInThisContext } from 'vm';

const root = resolvePath(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
for (const f of ['shared/scan-label-look.js', 'shared/scan-label-pool.ts', 'shared/scan-label-read.ts'])
  runInThisContext(appSource(resolvePath(root, f)), { filename: f });
const R = window.ScanLabelRead;

let made;
class FakeWorker {
  constructor(url) {
    if (FakeWorker.refuse) throw new Error('blocked');
    this.url = url;
    this.sent = [];
    this.ended = false;
    made.push(this);
  }
  postMessage(m) {
    this.sent.push(m);
  }
  terminate() {
    this.ended = true;
  }
  answer(m) {
    this.onmessage({ data: m });
  }
}

beforeEach(() => {
  made = [];
  FakeWorker.refuse = false;
  window.jsQR = require('../vendor/jsqr/jsQR.js'); // the page thread's jsQR, already there: no script is fetched
  globalThis.Worker = FakeWorker;
  R.configure({ load: null, worker: undefined, workers: 2 });
});
afterEach(() => {
  delete globalThis.Worker;
  R.configure({ worker: undefined, workers: null });
});

describe('ScanLabelRead in a worker', { timeout: 30000 }, () => {
  it('sends pages to the free workers in order and gives each read its own answer, whatever order they come back in', async () => {
    const px = w => ({ width: w, height: 1, data: new Uint8ClampedArray(w * 4) });
    const a = R.read(px(1));
    const b = R.read(new Blob(['x'], { type: 'image/jpeg' }));
    const c = R.read(px(3));
    // Two workers, one page each; the third page waits, so only two pages are held as pixels.
    expect(made).toHaveLength(2);
    expect(made.map(w => w.url)).toEqual(['/shared/scan-label-worker.js', '/shared/scan-label-worker.js']);
    expect(made[0].sent.map(m => m.px.width)).toEqual([1]);
    expect(made[1].sent[0].blob).toBeInstanceOf(Blob);
    expect(made[0].sent[0].id).toBeLessThan(made[1].sent[0].id);
    made[1].answer({ id: made[1].sent[0].id, got: { code: 'BBBBBBBBBBBB', upsideDown: false, turn: 0 } });
    // The second worker is free first: the third page goes to it.
    expect(made[1].sent.map(m => (m.px ? m.px.width : 'blob'))).toEqual(['blob', 3]);
    made[1].answer({ id: made[1].sent[1].id, got: { code: 'CCCCCCCCCCCC', upsideDown: false, turn: 0 } });
    made[0].answer({ id: made[0].sent[0].id, got: null });
    expect(await a).toBeNull();
    expect(await b).toEqual({ code: 'BBBBBBBBBBBB', upsideDown: false, turn: 0 });
    expect(await c).toMatchObject({ code: 'CCCCCCCCCCCC' });
    expect(R.loaded()).toBe(true);
  });

  it('an answer with another page’s id is never taken', async () => {
    const a = R.read({ width: 1, height: 1, data: new Uint8ClampedArray(4) });
    made[0].answer({ id: made[0].sent[0].id + 99, got: { code: 'WRONGWRONGWR', upsideDown: false, turn: 0 } });
    made[0].answer({ id: made[0].sent[0].id, got: null });
    expect(await a).toBeNull();
  });

  it('reads as many pages at once as the machine has spare cores, 1 to 4', () => {
    R.configure({ workers: null });
    const cores = navigator.hardwareConcurrency;
    for (const [n, want] of [
      [1, 1],
      [2, 1],
      [3, 2],
      [8, 4],
      [undefined, 1],
    ]) {
      Object.defineProperty(navigator, 'hardwareConcurrency', { value: n, configurable: true });
      expect(R.lanes(), String(n)).toBe(want);
    }
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: cores, configurable: true });
    R.configure({ worker: null });
    expect(R.lanes()).toBe(1);
  });

  it('a file the worker cannot make into pixels is made into pixels on the page, as before', async () => {
    const got = R.read(new Blob(['not a picture'], { type: 'image/jpeg' }));
    made[0].answer({ id: made[0].sent[0].id, needPixels: true });
    // Not a picture on the page either: no sticker, as before.
    expect(await got).toBeNull();
  });

  it('something that is not a page never goes to the worker', async () => {
    expect(await R.read(null)).toBeNull();
    expect(await R.read({})).toBeNull();
    expect(made).toHaveLength(0);
  });

  it('a stopped read ends its worker’s work; a stopped page still waiting is let go; the rest go on in order', async () => {
    const px = w => ({ width: w, height: 1, data: new Uint8ClampedArray(w * 4) });
    const first = new AbortController();
    const waiting = new AbortController();
    const stopped = R.read(px(1), { signal: first.signal });
    const other = R.read(px(2));
    const dropped = R.read(px(3), { signal: waiting.signal });
    const last = R.read(px(4));
    waiting.abort();
    await expect(dropped).rejects.toMatchObject({ reason: 'stopped' });
    first.abort();
    await expect(stopped).rejects.toMatchObject({ reason: 'stopped' });
    expect(made[0].ended).toBe(true);
    // A fresh worker takes the next waiting page; page 3 was never sent.
    expect(made).toHaveLength(3);
    expect(made[2].sent.map(m => m.px.width)).toEqual([4]);
    made[0].onmessage({ data: { id: made[0].sent[0].id, got: { code: 'WRONGWRONGWR', upsideDown: false, turn: 0 } } });
    made[1].answer({ id: made[1].sent[0].id, got: null });
    made[2].answer({ id: made[2].sent[0].id, got: { code: 'LASTLASTLAST', upsideDown: false, turn: 0 } });
    expect(await other).toBeNull();
    expect(await last).toMatchObject({ code: 'LASTLASTLAST' });
    expect(made.flatMap(w => w.sent.map(m => m.px.width))).not.toContain(3);
  });
});
