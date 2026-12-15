import { test, expect } from '@playwright/test';
import { chromiumArgs } from './chromium-args.js';

/* The safety copy of a take as it is recorded, the device side (docs/plans/audio-submissions-plan.md, "A take is
   saved to the server as it is recorded"; docs/decisions/2026-12-01-unsent-pieces-kept-24-hours.md): s/rec-safety.js
   and s/rec-recover.js through TakeSync's Demo half (s/take-sync-demo.js), whose "server" is the page's memory.
   Demo Mode with the `recordings` flag on, Chromium's fake microphone (FV_SYNTH_MIC=1 on a Mac whose sandbox keeps
   that device from answering). The timing tests run again with the CPU slowed four times. */

test.use({
  launchOptions: {
    args: chromiumArgs([
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ]),
  },
  permissions: ['microphone'],
  viewport: { width: 390, height: 844 },
  hasTouch: true,
});

const AID = 'demo-rec-1';
const CECE = 'demo-cece';

async function synthMic(page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const dest = ctx.createMediaStreamDestination();
      osc.frequency.value = 440;
      osc.connect(gain).connect(dest);
      osc.start();
      setInterval(() => (gain.gain.value = gain.gain.value > 0 ? 0 : 0.5), 500);
      return dest.stream;
    };
  });
}

/** The sample card signed in, on Coming Up. */
async function signIn(page) {
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await toComingUp(page);
}

// Coming Up on Assignments, where the recording piece is.
async function toComingUp(page) {
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: /Coming Up/ }).click();
}

async function start(page, { flag = true, slow = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (process.env.FV_SYNTH_MIC) await synthMic(page);
  await page.addInitScript(on => localStorage.setItem('fv-build-recordings', on ? '1' : '0'), flag);
  test.skip(slow && test.info().project.name.startsWith('webkit'), 'a slowed CPU needs Chromium');
  if (slow) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  await page.goto('/s/#demo-card-rec');
  await signIn(page);
  if (flag) {
    const ok = await page.evaluate(() => window.AudioRecorder.support().record);
    test.skip(!ok, 'this browser cannot record with a fake microphone');
    test.skip(test.info().project.name.startsWith('webkit'), 'WebKit: no recording with a fake microphone');
  }
  return errors;
}

/** Done, pressed as the gear's sign-out does it, wherever the page is (Demo Mode has no idle sign-out). */
async function signOut(page) {
  await page.evaluate(() => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.act = 'card-done';
    document.getElementById('app').appendChild(b);
    b.click();
  });
  await expect(page.getByRole('heading', { name: 'You’re signed out' })).toBeVisible();
  // Its pieces are handed to TakeSync, then AudioRecorder's own copies go.
  await expect.poll(() => fvrecKeys(page)).toEqual([]);
}

/** The clock moved on by `ms` (Date.now only: timers run as they were). */
const later = (page, ms) =>
  page.evaluate(by => {
    const real = Date.now;
    Date.now = () => real() + by;
  }, ms);

/** The unsent pieces carried to the server at sign-in, then the piece opened again at once: a piece that landed in the
    last minute says "elsewhere" only to another device (2026120108), so the same device gets its take back. */
async function comeBack(page) {
  await expect.poll(() => takeKeys(page), { timeout: 15000 }).toEqual([]);
}

async function signInAgain(page) {
  await page.getByRole('button', { name: 'Scan a Card' }).click();
  await signIn(page);
}

const piece = page => page.locator('.sp-piece', { hasText: 'The Conscription Crisis' });
const openPiece = page =>
  piece(page).locator('button[data-act="send-open"], button[data-act="rc-open"]').first().click();

const seconds = page =>
  page.evaluate(() => {
    const m = /(\d+):(\d+)/.exec((document.querySelector('[data-rtime]') || {}).textContent || '');
    return m ? +m[1] * 60 + +m[2] : -1;
  });

/** Record Here, and recording for `s` seconds (still recording when it returns). */
async function recordFor(page, s) {
  await openPiece(page);
  await page.getByRole('button', { name: 'Record Here' }).click();
  await page.getByRole('button', { name: 'Start Recording' }).click();
  await expect(page.getByRole('button', { name: 'Stop and save this part' })).toBeVisible({ timeout: 10000 });
  await page.waitForFunction(
    n => {
      const m = /(\d+):(\d+)/.exec((document.querySelector('[data-rtime]') || {}).textContent || '');
      return !!m && +m[1] * 60 + +m[2] >= n;
    },
    s,
    { timeout: (s + 30) * 1000 },
  );
}

async function stop(page) {
  await page.getByRole('button', { name: 'Stop and save this part' }).click();
  await expect(page.getByRole('heading', { name: 'Listen Back' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Keep This Part' })).toBeEnabled();
}

const server = (page, who = CECE) => page.evaluate(([a, s]) => window.TakeSyncDemo.server.pieces(a, s), [AID, who]);
const takes = (page, who = CECE) => page.evaluate(s => window.TakeSyncDemo.server.takes(s), who);
const network = (page, on) => page.evaluate(o => window.TakeSyncDemo.sim.network(o), on);
const takeKeys = page => page.evaluate(() => window.TakeSync.device.keys());
const fvrecKeys = page =>
  page.evaluate(() => window.AudioRecStore.keys().then(ks => ks.filter(k => k.indexOf('fvrec:') === 0)));

/** The Recording Stopped screen's time, in seconds. */
async function stoppedAt(page) {
  const h = page.getByRole('heading', { name: /^Recording Stopped at / });
  await expect(h).toBeVisible({ timeout: 15000 });
  const m = /(\d+):(\d+)/.exec(await h.innerText());
  return +m[1] * 60 + +m[2];
}

for (const slow of [false, true]) {
  test.describe(slow ? 'with the CPU slowed 4×' : 'at full speed', () => {
    test('25 seconds go to the server in order, in about 10-second pieces, while recording', async ({ page }) => {
      test.setTimeout(slow ? 180_000 : 90_000);
      const errors = await start(page, { slow });
      await recordFor(page, 12);
      // The first piece is on the server while the student is still recording.
      await expect.poll(() => server(page), { timeout: 15000 }).toEqual([0]);
      await page.waitForFunction(
        () => +(/(\d+):(\d+)/.exec(document.querySelector('[data-rtime]').textContent) || [0, 0, 0])[2] >= 25,
        null,
        { timeout: 60000 },
      );
      const at = await seconds(page);
      await stop(page);
      await expect.poll(() => server(page), { timeout: 15000 }).toEqual([0, 1, 2]);
      const out = await page.evaluate(a => {
        const S = window.TakeSyncDemo.server;
        const puts = S.puts().map(p => p.seq);
        const sizes = [0, 1, 2].map(n => S.blob(a, n, 'demo-cece').size);
        return { puts, sizes };
      }, AID);
      // Each piece number goes up from the one before: never one ahead of a lower one still to go.
      expect(out.puts).toEqual([...out.puts].sort((a, b) => a - b));
      for (const size of out.sizes) expect(size).toBeLessThan(64 * 1024);
      // Recovered, the server's run is the whole take.
      const back = await page.evaluate(a => window.TakeSync.recover(a), AID);
      expect(back.ms).toBeGreaterThanOrEqual((at - 1) * 1000);
      expect(errors).toEqual([]);
    });

    test('the upload failing all the way through changes nothing the student sees', async ({ page }) => {
      test.setTimeout(slow ? 150_000 : 60_000);
      const errors = await start(page, { slow });
      await network(page, false);
      await recordFor(page, 4);
      const early = (await page.locator('main').innerText()).replace(/\d/g, '#');
      const alerts = await page.locator('[role="alert"]:visible').count();
      const t0 = await seconds(page);
      await page.waitForTimeout(12000);
      const t1 = await seconds(page);
      // The clock ran on, and the screen is word for word what it was.
      expect(t1 - t0).toBeGreaterThanOrEqual(10);
      expect((await page.locator('main').innerText()).replace(/\d/g, '#')).toBe(early);
      await expect(page.locator('[role="alert"]:visible')).toHaveCount(alerts);
      await stop(page);
      expect(await server(page)).toEqual([]);
      // What could not go stays on the device, to be sent later.
      expect((await takeKeys(page)).length).toBeGreaterThan(0);
      await page.getByRole('button', { name: 'Keep This Part' }).click();
      await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1, { timeout: 15000 });
      expect(errors).toEqual([]);
    });
  });
}

test('a page killed mid-recording opens again on Recording Stopped, at the length recorded', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = await start(page);
  await recordFor(page, 10);
  const at = await seconds(page);
  // A refresh keeps the sample signed in until Sign Out (Colin, Dec 5 2026).
  await page.reload();
  await toComingUp(page);
  await openPiece(page);
  const back = await stoppedAt(page);
  // Pieces are kept every 3 seconds: at most the last few are lost.
  expect(back).toBeGreaterThanOrEqual(at - 4);
  expect(back).toBeLessThanOrEqual(at + 1);
  await expect(page.getByRole('button', { name: 'Save It as It Is' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start This Part Over' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('signed out and in again as the same student: the take comes back, the server filling what was sent', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = await start(page);
  await recordFor(page, 10);
  await expect.poll(() => server(page), { timeout: 15000 }).toEqual([0]);
  // The rest cannot go: it stays on the device, for this student.
  await network(page, false);
  await page.waitForFunction(
    () => +(/(\d+):(\d+)/.exec(document.querySelector('[data-rtime]').textContent) || [0, 0, 0])[2] >= 20,
    null,
    { timeout: 30000 },
  );
  const at = await seconds(page);
  // Signed out mid-recording: the recording stops and its last pieces are kept.
  await signOut(page);
  const kept = await takeKeys(page);
  expect(kept.length).toBeGreaterThan(0);
  expect(kept.every(k => k.startsWith('take|' + CECE + '|'))).toBe(true);
  await network(page, true);
  await signInAgain(page);
  await comeBack(page);
  await openPiece(page);
  const back = await stoppedAt(page);
  expect(back).toBeGreaterThanOrEqual(at - 4);
  expect(back).toBeLessThanOrEqual(at + 1);
  // The unsent pieces were carried to the server too, and are no longer only on the device.
  expect((await server(page)).length).toBeGreaterThan(1);
  if (process.env.FV_SHOTS) await page.screenshot({ path: process.env.FV_SHOTS + '/recovered-390.png' });
  expect(errors).toEqual([]);
});

test('another student signing in on the device never sees or sends the last one’s take', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = await start(page);
  await network(page, false);
  await recordFor(page, 8);
  await stop(page);
  await signOut(page);
  expect((await takeKeys(page)).length).toBeGreaterThan(0);
  await network(page, true);
  // The next card is another student's: the page signs in as another enrollment.
  await page.evaluate(() => {
    const from = window.StudentData.fromServer;
    window.StudentData.fromServer = res => {
      const p = from(res);
      p.student.id = 'demo-someone-else';
      return p;
    };
  });
  await signInAgain(page);
  await expect.poll(() => takeKeys(page)).toEqual([]);
  await openPiece(page);
  await expect(page.getByRole('heading', { name: 'How do you want to send it?' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Recording Stopped/ })).toHaveCount(0);
  expect(await server(page)).toEqual([]);
  expect(await page.evaluate(() => window.TakeSyncDemo.server.puts().length)).toBe(0);
  expect(errors).toEqual([]);
});

test('unsent pieces older than 24 hours are gone', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = await start(page);
  await network(page, false);
  await recordFor(page, 8);
  await stop(page);
  await signOut(page);
  expect((await takeKeys(page)).length).toBeGreaterThan(0);
  await network(page, true);
  await later(page, 25 * 60 * 60 * 1000);
  await signInAgain(page);
  await expect.poll(() => takeKeys(page)).toEqual([]);
  await openPiece(page);
  await expect(page.getByRole('heading', { name: 'How do you want to send it?' })).toBeVisible();
  expect(await server(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('Keep This Part and Record It Again delete the server’s copy', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = await start(page);
  await recordFor(page, 10);
  await stop(page);
  await expect.poll(() => takes(page), { timeout: 15000 }).toBe(1);
  await page.getByRole('button', { name: 'Keep This Part' }).click();
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1, { timeout: 15000 });
  await expect.poll(() => takes(page), { timeout: 15000 }).toBe(0);
  // Another take, thrown away by Record It Again, then the new one by Cancel.
  await page
    .getByRole('button', { name: /Record Part 2|Record Another Part|Record/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Start Recording' }).click();
  await expect(page.getByRole('button', { name: 'Stop and save this part' })).toBeVisible({ timeout: 10000 });
  await page.waitForFunction(() => /0:1[0-9]/.test(document.querySelector('[data-rtime]').textContent), null, {
    timeout: 30000,
  });
  await stop(page);
  await expect.poll(() => takes(page), { timeout: 15000 }).toBe(1);
  await page.getByRole('button', { name: 'Record It Again' }).click();
  await page.getByRole('button', { name: 'Start Recording' }).click();
  await expect(page.getByRole('button', { name: 'Stop and save this part' })).toBeVisible({ timeout: 10000 });
  await expect.poll(() => takes(page), { timeout: 15000 }).toBe(0);
  expect(errors).toEqual([]);
});

test('Start This Part Over and Save It as It Is on a recovered take delete the server’s copy', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await start(page);
  // Part of the take reaches the server, the rest waits on the device; then a sign-out.
  await recordFor(page, 10);
  await expect.poll(() => server(page), { timeout: 15000 }).toEqual([0]);
  await network(page, false);
  await page.waitForFunction(() => /0:1[4-9]/.test(document.querySelector('[data-rtime]').textContent), null, {
    timeout: 30000,
  });
  await signOut(page);
  await network(page, true);
  await signInAgain(page);
  await comeBack(page);
  await openPiece(page);
  await stoppedAt(page);
  await page.getByRole('button', { name: 'Start This Part Over' }).click();
  await page.getByRole('button', { name: 'Start Recording' }).click();
  await expect(page.getByRole('button', { name: 'Stop and save this part' })).toBeVisible({ timeout: 10000 });
  // The old take is gone at once; the new one reaches the server only with its first piece.
  await expect.poll(() => takes(page), { timeout: 5000 }).toBe(0);
  await page.getByRole('button', { name: 'Cancel' }).click();
  // Again, kept this time.
  await recordFor(page, 10);
  await expect.poll(() => server(page), { timeout: 15000 }).toEqual([0]);
  await network(page, false);
  await page.waitForFunction(() => /0:1[4-9]/.test(document.querySelector('[data-rtime]').textContent), null, {
    timeout: 30000,
  });
  await signOut(page);
  await network(page, true);
  await signInAgain(page);
  await comeBack(page);
  await openPiece(page);
  await stoppedAt(page);
  await page.getByRole('button', { name: 'Save It as It Is' }).click();
  await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1, { timeout: 15000 });
  await expect.poll(() => takes(page), { timeout: 15000 }).toBe(0);
  expect(errors).toEqual([]);
});

test('with the recordings flag off, nothing of the safety copy runs', async ({ page }) => {
  const errors = await start(page, { flag: false });
  expect(await page.evaluate(() => window.RecSafety.T())).toBe(null);
  await signOut(page);
  await signInAgain(page);
  expect(await page.evaluate(() => window.TakeSyncDemo.server.puts().length)).toBe(0);
  expect(await takeKeys(page)).toEqual([]);
  expect(errors).toEqual([]);
});
