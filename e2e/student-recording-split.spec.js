import { test, expect } from '@playwright/test';
import { chromiumArgs } from './chromium-args.js';

/* Split Here on a part recorded on an earlier visit (Colin, Dec 1 2026: "to be able to split something they recorded
   yesterday ... other kids can add their parts in the middles"). Demo Mode with the `recordings` flag on, Chromium's
   fake microphone: record a part, leave Your Recording, come back, split that part (nothing is uploaded again: the
   second half plays the same file, s/rec-data-split.js), record a new part, move it between the halves, and Play All
   plays the three parts in that order, each half its own stretch of the one file. Again with the CPU slowed 4x and 6x, and with the page held busy at each
   press that changes the recording. */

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

async function synthMic(page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const dest = ctx.createMediaStreamDestination();
      osc.frequency.value = 440;
      osc.connect(dest);
      osc.start();
      return dest.stream;
    };
  });
}

async function start(page, cpu) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (process.env.FV_SYNTH_MIC) await synthMic(page);
  await page.addInitScript(() => localStorage.setItem('fv-build-recordings', '1'));
  if (cpu) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  }
  await page.goto('/s/#demo-card-rec');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: /Coming Up/ }).click();
  return errors;
}

const openPiece = page =>
  page
    .locator('.sp-piece', { hasText: 'The Conscription Crisis' })
    .locator('button[data-act="send-open"], button[data-act="rc-open"]')
    .first()
    .click();
const SLOW = { timeout: 30_000 };

/* A press, then the page held busy for `hold` ms in the same task (Lesson 22): what follows must not depend on
   time passing, only on what the page does. The button is found in that same task, so a redraw just before cannot
   leave the press on a button no longer on the page. Without a hold, Playwright's own click. */
async function press(page, sel, hold, name) {
  if (!hold)
    return page
      .locator(sel)
      .filter(name ? { hasText: name } : {})
      .first()
      .click();
  await expect(page.locator(sel).first()).toBeEnabled(SLOW);
  const done = await page.evaluate(
    ([s, ms, n]) => {
      const el = [...document.querySelectorAll(s)].find(b => !n || b.textContent.includes(n));
      if (!el) return false;
      el.click();
      const end = performance.now() + ms;
      while (performance.now() < end) {
        /* the main thread is busy */
      }
      return true;
    },
    [sel, hold, name || ''],
  );
  expect(done).toBe(true);
}
const ids = page => page.locator('.sp-rec-row[data-part]').evaluateAll(rows => rows.map(r => r.dataset.part));

/** Records about `s` seconds from the button `from`, and keeps the part. */
async function record(page, from, s, hold) {
  await page.getByRole('button', { name: from }).click();
  await page.getByRole('button', { name: 'Start Recording' }).click();
  await expect(page.getByRole('button', { name: 'Stop and save this part' })).toBeVisible(SLOW);
  await page.waitForFunction(
    n => {
      const t = document.querySelector('[data-rtime]');
      const m = t && /(\d+):(\d+)/.exec(t.textContent);
      return !!m && +m[1] * 60 + +m[2] >= n;
    },
    s,
    SLOW,
  );
  await page.getByRole('button', { name: 'Stop and save this part' }).click();
  await expect(page.getByRole('heading', { name: 'Listen Back' })).toBeVisible(SLOW);
  await expect(page.getByRole('button', { name: 'Keep This Part' })).toBeEnabled(SLOW);
  await press(page, '[data-act="rec-keep"]', hold);
  await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible(SLOW);
}

// Each at full speed, with the CPU slowed 4x and 6x, and with the page held busy for 3 s at every press that changes
// the recording (Lesson 22).
for (const v of [
  { name: 'at full speed' },
  { name: 'CPU 4x', cpu: 4 },
  { name: 'CPU 6x', cpu: 6 },
  { name: 'busy 3 s', hold: 3000 },
]) {
  test(`record, leave, come back, split the earlier part, record a part between the halves, play all in order (${v.name})`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const hold = v.hold || 0;
    test.skip(test.info().project.name.startsWith('webkit'), 'WebKit: no recording with a fake microphone');
    const errors = await start(page, v.cpu);
    expect(await page.evaluate(() => window.AudioRecorder.support().record)).toBe(true);
    await openPiece(page);
    await record(page, 'Record Here', 4, hold);
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1, SLOW);
    const [first] = await ids(page);

    // Leave Your Recording, and come back to it: the part is the server's (Demo Mode's) now, not this visit's take.
    // Back to Check and Send, back to the list, and the piece opened again from its card.
    await press(page, 'button[aria-label="Back"]', hold);
    await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible(SLOW);
    await press(page, 'button[aria-label="Back"]', hold);
    await expect(page.locator('.sp-piece', { hasText: 'The Conscription Crisis' })).toBeVisible(SLOW);
    await openPiece(page);
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible(SLOW);
    await expect.poll(() => ids(page), SLOW).toEqual([first]);

    // Split it in the middle (Edit a Part, Split Here behind More edits).
    await page.getByRole('button', { name: 'Open Part 1' }).click();
    await page.getByRole('button', { name: /Edit \(Trim and Cut\)/ }).click();
    await expect(page.getByRole('heading', { name: 'Edit Part 1' })).toBeVisible(SLOW);
    const wave = await page.locator('[data-ed="wave"]').boundingBox();
    await page.mouse.click(wave.x + wave.width * 0.5, wave.y + wave.height / 2);
    await page.getByRole('button', { name: 'More edits' }).click();
    await page.getByRole('menuitem', { name: 'Split Here' }).click();
    await expect(page.locator('[data-ed="note"]')).toContainText('Splits Into Two Parts at', SLOW);
    await press(page, '[data-act="rec-ed-done"]', hold);
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(2, SLOW);
    const [a, b] = await ids(page);
    expect(a).toBe(first);

    // A new part (a commercial), recorded at the end, then moved up between the halves.
    await record(page, 'Keep Going: Record Part 3', 2, hold);
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(3, SLOW);
    const ad = (await ids(page))[2];
    await page.getByRole('button', { name: 'Open Part 3' }).click();
    await press(page, '[data-act="rec-up"]', hold);
    await expect.poll(() => ids(page), SLOW).toEqual([a, ad, b]);
    await page.getByRole('button', { name: 'Close' }).click();

    // Play All: the three parts in that order; the halves are two stretches of one file, one after the other.
    await page.evaluate(() => {
      const make = window.AudioPlayer.create;
      window.__played = [];
      window.AudioPlayer.create = function (o) {
        window.__played.push(o.segments.map(s => ({ id: s.part.id, from: s.from, to: s.to, url: o.urlOf(s.part) })));
        return make.apply(this, arguments);
      };
    });
    await press(page, '[data-play="all"]', hold);
    await expect(page.locator('[data-pwords="all"]')).toContainText('Pause ·', SLOW);
    const played = await page.evaluate(() => window.__played.at(-1));
    expect(played.map(s => s.id)).toEqual([a, ad, b]);
    expect(played[0].url).toBe(played[2].url);
    expect(played[1].url).not.toBe(played[0].url);
    expect(played[0].to).toBe(played[2].from);
    expect(played[0].from).toBe(0);
    await page.getByRole('button', { name: 'Play the recording' }).click();
    await expect(page.locator('[data-pwords="all"]')).toContainText('Play All', SLOW);

    // Delete the first half: the second still plays its stretch of the file.
    await page.getByRole('button', { name: 'Open Part 1' }).click();
    await page.getByRole('button', { name: 'Delete This Part' }).click();
    await press(page, '[data-act="rec-delete-yes"]', hold);
    await expect.poll(() => ids(page), SLOW).toEqual([ad, b]);
    await press(page, '[data-play="part:' + b + '"]', hold);
    await expect(page.getByRole('button', { name: 'Pause Part 2' })).toBeVisible(SLOW);
    const kept = await page.evaluate(() => window.__played.at(-1));
    expect(kept.map(s => s.id)).toEqual([b]);
    expect(kept[0].url).toBe(played[2].url);
    expect(errors).toEqual([]);
  });
}
