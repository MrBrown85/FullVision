import { test, expect } from '@playwright/test';
import { chromiumArgs } from './chromium-args.js';
import { fits, contrast } from './student-card-fake.js';

/* The teacher's Maximum Length on Record Here warns and never stops (Colin, Dec 2: "Yes, warn only"; s/rec-limit.js).
   Demo Mode's sample recording piece has an 8-minute limit, In All. The page's clock is Playwright's: the timer is
   the recorder's performance.now() and the page's own 200 ms tick, both moved by page.clock, never by waiting.

   The microphone is a stand-in recorder (AudioRecorder.start answers a handle whose time is performance.now()), so
   WebKit, which cannot record with Playwright's fake device, runs every step too. The last test records with
   Chromium's real recorder and fake device. The slowed runs (CPU 6×, Chromium) are one short step each. */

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

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const MIN = 60_000;

/** AudioRecorder.start answers a handle timed by performance.now(), as shared/audio-rec-session.js's is. */
function standInRecorder() {
  let real;
  Object.defineProperty(window, 'AudioRecorder', {
    configurable: true,
    get: () => real,
    set(v) {
      real = Object.assign({}, v, {
        support: () => Object.assign(v.support(), { record: true, mime: 'audio/webm' }),
        start() {
          let done = 0;
          let since = performance.now();
          let on = false; // armed: nothing is recorded until go(), as shared/audio-rec-session.js's handle
          const time = () => done + (on ? performance.now() - since : 0);
          window.__recTime = time;
          return Promise.resolve({
            time,
            go() {
              since = performance.now();
              on = true;
            },
            pause() {
              done = time();
              on = false;
            },
            resume() {
              since = performance.now();
              on = true;
            },
            stop() {
              const ms = time();
              on = false;
              window.__recStopped = (window.__recStopped || 0) + 1;
              return Promise.resolve({
                blob: new Blob([new Uint8Array(64)], { type: 'audio/webm' }),
                mime: 'audio/webm',
                ms,
              });
            },
          });
        },
      });
    },
  });
}

/** Every word the polite live region says, in order. */
function listen() {
  window.__said = [];
  new MutationObserver(() => {
    const box = document.querySelector('[data-rlimit-say]');
    if (box && box.textContent && box.textContent !== window.__said[window.__said.length - 1])
      window.__said.push(box.textContent);
  }).observe(document, { subtree: true, childList: true, characterData: true });
}

/** The sample card on Coming Up, with the clock in the test's hands. */
async function start(page, { preset = 'rec', slow = false, stand = true, wide = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  test.skip(slow && test.info().project.name.startsWith('webkit'), 'a slowed CPU needs Chromium');
  await page.clock.install();
  if (stand) await page.addInitScript(standInRecorder);
  await page.addInitScript(listen);
  await page.addInitScript(() => localStorage.setItem('fv-build-recordings', '1'));
  if (slow) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  }
  await page.goto('/s/#demo-card-' + preset);
  if (wide) await page.addStyleTag({ content: WIDE });
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: /Coming Up/ }).click();
  await page
    .locator('.sp-piece', { hasText: 'The Conscription Crisis' })
    .locator('button[data-act="send-open"], button[data-act="rc-open"]')
    .first()
    .click();
  return errors;
}

/** From the screen with the button `from`, onto Record Here with the timer running. */
async function recordFrom(page, from) {
  await page.getByRole('button', { name: from }).click();
  await page.getByRole('button', { name: 'Start Recording' }).click();
  await expect(page.locator('[data-act="rec-stop"]')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('[data-rtime]')).not.toHaveCount(0);
  // From here the page's time moves only when the test moves it.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
}

/** The page's clock moved on until the take is `ms` long (the stand-in recorder's own time). */
async function at(page, ms) {
  const now = await page.evaluate(() => window.__recTime());
  await page.clock.fastForward(Math.max(0, Math.ceil(ms - now)));
}

const line = page => page.locator('.sp-rec-stage [data-rlimit]');
const timer = page => page.locator('.sp-rec-stage [data-rtime]');
const said = page => page.evaluate(() => window.__said);

/** The timer's colour, and its contrast with the screen behind it. */
async function timerColour(page, loc = timer(page)) {
  return loc.evaluate(el => {
    const rgb = s =>
      s
        .match(/\d+(\.\d+)?/g)
        .slice(0, 3)
        .map(Number);
    const lum = c => {
      const [r, g, b] = c.map(v => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    let n = el;
    let bg = 'rgba(0, 0, 0, 0)';
    while (n && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) {
      bg = getComputedStyle(n).backgroundColor;
      n = n.parentElement;
    }
    const a = lum(rgb(getComputedStyle(el).color));
    const b = lum(rgb(bg));
    return { color: getComputedStyle(el).color, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
  });
}

test.describe('Record Here with a Maximum Length', () => {
  test('the limit, the last 20 seconds, then over: the timer turns orange and recording goes on', async ({ page }) => {
    const errors = await start(page);
    await recordFrom(page, 'Record Here');
    await expect(line(page)).toHaveText('Up to 8 min');
    await expect(timer(page)).not.toHaveClass(/is-over/);
    const before = await timerColour(page);
    await fits(page);

    // 7:40 recorded: 20 seconds left, counting down beside the timer, said once.
    await at(page, 7 * MIN + 40_000);
    await expect(timer(page)).toHaveText('7:40');
    await expect(line(page)).toHaveText('20 seconds left');
    await at(page, 7 * MIN + 59_000);
    await expect(line(page)).toHaveText('1 second left');
    await expect(timer(page)).not.toHaveClass(/is-over/);

    // At 8:00 the timer turns orange and keeps going; nothing stops.
    await at(page, 8 * MIN);
    await expect(timer(page)).toHaveText('8:00');
    await expect(line(page)).toHaveText('You reached 8 min. You can keep going.');
    await expect(timer(page)).toHaveClass(/is-over/);
    const over = await timerColour(page);
    expect(over.color).not.toBe(before.color);
    expect(over.color).toBe('rgb(180, 83, 9)'); // --amber
    expect(over.ratio).toBeGreaterThanOrEqual(4.5);
    await contrast(page);

    await at(page, 10 * MIN + 30_000);
    await expect(timer(page)).toHaveText('10:30');
    await expect(line(page)).toHaveText('2 min past 8 min. You can keep going.');
    await expect(page.locator('[data-rstatus]')).toHaveText('Recording');
    await expect(page.getByRole('button', { name: 'Stop and save this part' })).toBeVisible();
    expect(await page.evaluate(() => window.__recStopped || 0)).toBe(0);
    // Each warning was said once, not every second.
    expect(await said(page)).toEqual(['20 seconds left', 'You reached 8 min. You can keep going.']);

    // Paused, the time and the words hold; Keep Recording carries on.
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.clock.fastForward(MIN);
    await expect(timer(page)).toHaveText('10:30');
    await page.getByRole('button', { name: 'Keep Recording' }).click();
    await page.clock.fastForward(MIN);
    await expect(line(page)).toHaveText('3 min past 8 min. You can keep going.');

    // Stop is the student's: Listen Back has the whole take.
    await page.getByRole('button', { name: 'Stop and save this part' }).click();
    await expect(page.getByRole('heading', { name: 'Listen Back' })).toBeVisible();
    expect(await page.evaluate(() => window.__recStopped)).toBe(1);
    expect(errors).toEqual([]);
  });

  test('In All: earlier parts count, so the line says what is left', async ({ page }) => {
    // The draft preset has two parts, 2:40 and 2:12: 4:52 of the 8 minutes.
    const errors = await start(page, { preset: 'rec-draft' });
    await recordFrom(page, 'Keep Going: Record Part 3');
    await expect(line(page)).toHaveText('3 min 8 sec left');
    await at(page, 2 * MIN + 48_000);
    await expect(line(page)).toHaveText('20 seconds left');
    await at(page, 3 * MIN + 8_000);
    await expect(timer(page)).toHaveText('3:08');
    await expect(line(page)).toHaveText('You reached 8 min. You can keep going.');
    await expect(timer(page)).toHaveClass(/is-over/);
    expect(errors).toEqual([]);
  });

  test('with the script showing, the line sits under the switch and the nav timer turns orange', async ({ page }) => {
    const errors = await start(page);
    await page.getByRole('button', { name: 'Write It Here' }).click();
    await page.locator('[contenteditable="true"], textarea').first().click();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.type('Line ' + i + ' of what I want to say about the conscription crisis.');
      await page.keyboard.press('Enter');
    }
    await page.clock.runFor(3_000);
    await page.getByRole('button', { name: 'Back' }).first().click();
    await recordFrom(page, 'Record Here');
    await expect(page.getByRole('switch', { name: 'Show My Script' })).toHaveAttribute('aria-checked', 'true');
    const limit = page.locator('.has-script [data-rlimit]');
    await expect(limit).toHaveText('Up to 8 min');
    expect((await timerColour(page, page.locator('.sp-rec-nav [data-rtime]'))).color).not.toBe('rgb(180, 83, 9)');
    await at(page, 8 * MIN + 5_000);
    await expect(page.locator('.sp-rec-nav [data-rtime]')).toHaveText('8:05');
    // The top bar's timer turns the same orange as the big one, readable on the bar's white.
    const navTimer = page.locator('.sp-rec-nav [data-rtime]');
    await expect(navTimer).toHaveClass(/is-over/);
    const navOver = await timerColour(page, navTimer);
    expect(navOver.color).toBe('rgb(180, 83, 9)'); // --amber
    expect(navOver.ratio).toBeGreaterThanOrEqual(4.5);
    await expect(limit).toHaveText('You reached 8 min. You can keep going.');
    const sw = await page.getByRole('switch', { name: 'Show My Script' }).boundingBox();
    const box = await limit.boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(sw.y + sw.height - 1);
    await fits(page);
    await contrast(page);
    // Turning the script off draws the screen again: the line and the colour come back as they were, not said again.
    await page.getByRole('switch', { name: 'Show My Script' }).click();
    await expect(line(page)).toHaveText('You reached 8 min. You can keep going.');
    await page.clock.fastForward(1_000);
    await expect(timer(page)).toHaveClass(/is-over/);
    expect(await said(page)).toEqual(['You reached 8 min. You can keep going.']);
    expect(errors).toEqual([]);
  });

  for (const width of [320, 430]) {
    test(`fits at ${width} px in the wide font, at each step`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      const errors = await start(page, { wide: true });
      await recordFrom(page, 'Record Here');
      await fits(page);
      for (const [ms, words] of [
        [7 * MIN + 45_000, '15 seconds left'],
        [10 * MIN + 15_000, '2 min past 8 min. You can keep going.'],
        [70 * MIN, '62 min past 8 min. You can keep going.'],
      ]) {
        await at(page, ms);
        await expect(line(page)).toHaveText(words);
        await fits(page);
        const box = await line(page).boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        // Stop is still on screen at the top right, and Pause under the words.
        const stop = await page.getByRole('button', { name: 'Stop and save this part' }).boundingBox();
        expect(stop.x).toBeGreaterThanOrEqual(0);
        expect(stop.x + stop.width).toBeLessThanOrEqual(width);
        const pause = await page.getByRole('button', { name: 'Pause', exact: true }).boundingBox();
        expect(pause.y).toBeGreaterThan(box.y + box.height);
      }
      expect(errors).toEqual([]);
    });
  }
});

test.describe('with the CPU slowed 6×', () => {
  test('going over turns the timer orange and the recording goes on', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await start(page, { slow: true });
    await recordFrom(page, 'Record Here');
    await at(page, 9 * MIN + 1_000);
    await expect(line(page)).toHaveText('1 min past 8 min. You can keep going.');
    await expect(timer(page)).toHaveClass(/is-over/);
    await expect(page.locator('[data-rstatus]')).toHaveText('Recording');
    expect(await said(page)).toEqual(['You reached 8 min. You can keep going.']);
    expect(errors).toEqual([]);
  });

  test('the countdown moves on the page clock', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await start(page, { slow: true });
    await recordFrom(page, 'Record Here');
    await at(page, 7 * MIN + 50_000);
    await expect(line(page)).toHaveText('10 seconds left');
    expect(errors).toEqual([]);
  });
});

test.describe('the real recorder (Chromium)', () => {
  test('past the limit with the fake microphone, it records on and Stop keeps the take', async ({ page }) => {
    test.skip(test.info().project.name.startsWith('webkit'), 'WebKit cannot record with a fake microphone');
    const errors = await start(page, { stand: false });
    const ok = await page.evaluate(() => window.AudioRecorder.support().record);
    test.skip(!ok, 'this browser cannot record with a fake microphone');
    await recordFrom(page, 'Record Here');
    await page.clock.fastForward(8 * MIN + 2_000);
    await expect(line(page)).toHaveText('You reached 8 min. You can keep going.');
    await expect(timer(page)).toHaveClass(/is-over/);
    await expect(page.locator('[data-rstatus]')).toHaveText('Recording');
    await page.getByRole('button', { name: 'Stop and save this part' }).click();
    await expect(page.getByRole('heading', { name: 'Listen Back' })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
