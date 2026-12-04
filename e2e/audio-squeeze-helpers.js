import { expect } from '@playwright/test';

/* What the squeeze specs on the student's page share (e2e/audio-squeeze-student.spec.js,
   e2e/audio-squeeze-phone.spec.js): a WAV made in Node, Demo Mode's recording piece opened with RecData.addPart
   watched, and a stand-in for the squeeze worker. */

/** A WAV in Node: `sec` seconds, `rate`, `bits` (8 or 16), mono; a tone, or noise. */
export function wav(sec, { rate = 44100, bits = 16, noise = false, code = 1 } = {}) {
  const n = Math.round(sec * rate);
  const bps = bits / 8;
  const buf = Buffer.alloc(44 + n * bps);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * bps, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(code, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * bps, 28);
  buf.writeUInt16LE(bps, 32);
  buf.writeUInt16LE(bits, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * bps, 40);
  let seed = 7;
  for (let i = 0; i < n; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const v = noise ? seed / 0x7fffffff - 0.5 : 0.4 * Math.sin((2 * Math.PI * 330 * i) / rate);
    if (bits === 8)
      buf.writeUInt8(code === 7 ? 0x80 ^ (Math.round(v * 100) & 0x7f) : Math.round(128 + v * 120), 44 + i);
    else buf.writeInt16LE(Math.round(v * 30000), 44 + i * 2);
  }
  return buf;
}

/** Opens Demo Mode's card and the recording piece; watches what goes up. `hold` keeps every upload at 40%. */
export async function start(page, { flag = true, hold = false, before, memory = 8 } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(on => localStorage.setItem('fv-build-recordings', on ? '1' : '0'), flag);
  // The device's memory as navigator.deviceMemory says it (null: a device that does not say, as every iPhone and
  // iPad). A larger device by default, so a test says when it means a phone.
  await page.addInitScript(gb => {
    if (gb === null) delete Navigator.prototype.deviceMemory;
    else Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => gb, configurable: true });
  }, memory);
  await page.addInitScript(hold => {
    window.__added = [];
    const watch = setInterval(() => {
      if (!window.RecData || !window.RecData.addPart) return;
      clearInterval(watch);
      const add = window.RecData.addPart;
      window.RecData.addPart = function (aid, file, onProgress) {
        window.__added.push({ mime: file.mime, size: file.blob.size, ms: file.ms, peaks: (file.peaks || []).length });
        if (hold) return new Promise(() => onProgress(0.4));
        return add.apply(this, arguments);
      };
    }, 1);
  }, hold);
  if (before) await before(page);
  // FV_CPU_SLOW=6: the page's CPU slowed six times (Chromium only), as on GitHub's runners.
  if (process.env.FV_CPU_SLOW && page.context().browser().browserType().name() === 'chromium')
    await (
      await page.context().newCDPSession(page)
    ).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU_SLOW) });
  await page.goto('/s/#demo-card-rec');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: /Coming Up/ }).click();
  if (!flag) return errors;
  const piece = page.locator('.sp-piece', { hasText: 'The Conscription Crisis' });
  await piece.locator('button[data-act="send-open"], button[data-act="rc-open"]').first().click();
  await expect(page.getByRole('heading', { name: 'How do you want to send it?' })).toBeVisible();
  return errors;
}

export const choose = (page, file) => page.locator('input[data-rec-file]').first().setInputFiles(file);
export const added = page => page.evaluate(() => window.__added);

/** A worker that answers like shared/audio-squeeze-worker.js: progress to `stopAt` of 5, then `then`. */
export const standIn = (stopAt, then) => `
self.onmessage = async e => {
  const m = e.data;
  if (m.type !== 'file' && m.type !== 'begin') return;
  for (let i = 1; i <= ${stopAt}; i++) {
    await new Promise(r => setTimeout(r, 30));
    self.postMessage({ type: 'progress', id: m.id, done: i, total: 5 });
  }
  const piece = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);
  self.postMessage({ type: 'piece', id: m.id, bytes: piece });
  ${then === 'fail' ? "self.postMessage({ type: 'error', id: m.id, code: 'failed', message: 'RangeError: out of memory' });" : ''}
};`;
export const workerAs = body => page =>
  page.route('**/shared/audio-squeeze-worker.js', r =>
    r.fulfill({ status: 200, contentType: 'text/javascript', body }),
  );
