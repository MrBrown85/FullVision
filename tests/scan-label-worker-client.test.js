/**
 * ScanLabelRead's worker side (shared/scan-label-read.js, issue 1881), with a stand-in Worker: answers
 * go back to the read that asked by id, never by the order they arrive; a worker that cannot start or
 * stops leaves every page it held to the page's own thread, with the same answer; a stopped read ends
 * the worker's work and the pages after it go to a fresh worker, in order. That the real worker answers
 * exactly as before is e2e/scan-label-worker.spec.js.
 */
import './setup.js';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import { resolve as resolvePath } from 'path';
import { runInThisContext } from 'vm';

const root = resolvePath(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
for (const f of ['shared/scan-label-look.js', 'shared/scan-label-read.js'])
  runInThisContext(readFileSync(resolvePath(root, f), 'utf-8'), { filename: f });
const R = window.ScanLabelRead;

/* A page with a sticker, as raw pixels (the unit tests' way of drawing one). */
function stickerPage(code) {
  const width = 400;
  const height = 300;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const qr = qrcode(1, 'Q');
  qr.addData('FVS' + code, 'Alphanumeric');
  qr.make();
  const n = qr.getModuleCount();
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c)) continue;
      for (let dy = 0; dy < 6; dy++)
        for (let dx = 0; dx < 6; dx++) {
          const i = ((40 + r * 6 + dy) * width + 40 + c * 6 + dx) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
    }
  return { width, height, data };
}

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
  R.configure({ load: null, worker: undefined });
});
afterEach(() => {
  delete globalThis.Worker;
  R.configure({ worker: undefined });
});

const tick = () => new Promise(r => setTimeout(r, 0));

describe('ScanLabelRead in a worker', { timeout: 30000 }, () => {
  it('sends pages in order and gives each read its own answer, whatever order they come back in', async () => {
    const a = R.read({ width: 1, height: 1, data: new Uint8ClampedArray(4) });
    const b = R.read(new Blob(['x'], { type: 'image/jpeg' }));
    expect(made).toHaveLength(1);
    expect(made[0].url).toBe('/shared/scan-label-worker.js');
    const [ma, mb] = made[0].sent;
    expect(ma.id).toBeLessThan(mb.id);
    expect(ma.px.width).toBe(1);
    expect(mb.blob).toBeInstanceOf(Blob);
    made[0].answer({ id: mb.id, got: { code: 'BBBBBBBBBBBB', upsideDown: false, turn: 0 } });
    made[0].answer({ id: ma.id, got: null });
    expect(await a).toBeNull();
    expect(await b).toEqual({ code: 'BBBBBBBBBBBB', upsideDown: false, turn: 0 });
    expect(R.loaded()).toBe(true);
  });

  it('reads a page on the page’s own thread when the look failed in the worker, with the same answer', async () => {
    const pic = stickerPage('K7M4QX2PABCD');
    const got = R.read(pic);
    made[0].answer({ id: made[0].sent[0].id, failed: true });
    expect(await got).toEqual({ code: 'K7M4QX2PABCD', upsideDown: false, turn: 0 });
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

  it('a worker that cannot start leaves every page it held, and every page after, to the page', async () => {
    const one = R.read(stickerPage('23456789ABCD'));
    const two = R.read(stickerPage('ZZZZYYYYXXXX'));
    made[0].onerror({ preventDefault() {} });
    expect(made[0].ended).toBe(true);
    expect(await one).toEqual({ code: '23456789ABCD', upsideDown: false, turn: 0 });
    expect(await two).toEqual({ code: 'ZZZZYYYYXXXX', upsideDown: false, turn: 0 });
    expect(await R.read(stickerPage('K7M4QX2PABCD'))).toMatchObject({ code: 'K7M4QX2PABCD' });
    expect(made).toHaveLength(1);
  });

  it('a browser that refuses to make a worker reads on the page', async () => {
    FakeWorker.refuse = true;
    expect(await R.read(stickerPage('K7M4QX2PABCD'))).toMatchObject({ code: 'K7M4QX2PABCD' });
  });

  it('a stopped read ends the worker’s work; the pages after it go to a fresh worker, in order', async () => {
    const ctl = new AbortController();
    const stopped = R.read({ width: 1, height: 1, data: new Uint8ClampedArray(4) }, { signal: ctl.signal });
    const next = R.read({ width: 2, height: 2, data: new Uint8ClampedArray(16) });
    const last = R.read({ width: 3, height: 3, data: new Uint8ClampedArray(36) });
    ctl.abort();
    await expect(stopped).rejects.toMatchObject({ reason: 'stopped' });
    expect(made[0].ended).toBe(true);
    expect(made).toHaveLength(2);
    expect(made[1].sent.map(m => m.px.width)).toEqual([2, 3]);
    // The old worker's late answer, if one came, names nothing.
    made[0].answer({ id: made[0].sent[1].id, got: { code: 'WRONGWRONGWR', upsideDown: false, turn: 0 } });
    made[1].answer({ id: made[1].sent[0].id, got: null });
    made[1].answer({ id: made[1].sent[1].id, got: { code: 'LASTLASTLAST', upsideDown: false, turn: 0 } });
    expect(await next).toBeNull();
    expect(await last).toMatchObject({ code: 'LASTLASTLAST' });
  });

  it('a read already stopped never reaches the worker', async () => {
    const ctl = new AbortController();
    ctl.abort();
    await expect(R.read(stickerPage('K7M4QX2PABCD'), { signal: ctl.signal })).rejects.toMatchObject({
      reason: 'stopped',
    });
    expect(made).toHaveLength(0);
  });

  it('a read stopped on the page’s own thread ends at its next pause', async () => {
    R.configure({ worker: null });
    const ctl = new AbortController();
    const got = R.read(stickerPage('K7M4QX2PABCD'), { signal: ctl.signal });
    await tick();
    ctl.abort();
    await expect(got).rejects.toMatchObject({ reason: 'stopped' });
    expect(made).toHaveLength(0);
  });
});
